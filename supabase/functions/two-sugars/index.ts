// Two Sugars' two emails: "someone would like an invite" to the host, and the invite itself once the host approves.
// It only ever writes to those two people, so the public form can't be used to send mail to anyone else.
//
// Deploy with: supabase functions deploy two-sugars --no-verify-jwt --project-ref YOUR_PROJECT
// Settings (project secrets): RESEND_API_KEY and EMAIL_FROM, and TWO_SUGARS_HOST_EMAIL for where requests go.

const env = (name: string) => Deno.env.get(name) ?? "";
const SITE = env("TWO_SUGARS_SITE") || "https://2sugars.benborne.net/";
const MAIL_API = env("TWO_SUGARS_MAIL_API") || "https://api.resend.com/emails"; // changed only in tests
const HOST_EMAIL = env("TWO_SUGARS_HOST_EMAIL");
// Same address as the project's other emails, under this app's own name.
const FROM = `Two Sugars <${env("EMAIL_FROM").match(/<([^<>]+)>/)?.[1] ?? env("EMAIL_FROM").trim()}>`;

// Used for one thing: two_sugars_ask, which the public key isn't allowed to call.
function serverKey() {
  try {
    const keys = JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}");
    const key = keys.default ?? Object.values(keys)[0];
    if (typeof key === "string" && key) return key;
  } catch { /* an older project */ }
  return env("SUPABASE_SERVICE_ROLE_KEY");
}

const HEADERS = {
  "Access-Control-Allow-Origin": new URL(SITE).origin,
  "Access-Control-Allow-Headers": "apikey, content-type, x-two-sugars",
  "Access-Control-Allow-Methods": "POST",
  "Content-Type": "application/json",
};
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: HEADERS });
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

async function rpc(name: string, body: unknown, headers: Record<string, string>) {
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/rpc/two_sugars_${name}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text();
  return { ok: res.ok, status: res.status, data: text ? JSON.parse(text) : null };
}

/** True once the email service has accepted it. */
async function send(to: string, subject: string, lines: string[], button: { text: string; url: string }, after: string, replyTo?: string) {
  if (!env("RESEND_API_KEY") || !env("EMAIL_FROM") || !to) return false;
  const p = (s: string, style = "") => `<p style="margin:0 0 14px;white-space:pre-line;${style}">${esc(s)}</p>`;
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#2a0f12;max-width:520px">${lines.map((l) => p(l)).join("")}
<p style="margin:22px 0"><a href="${esc(button.url)}" style="display:inline-block;padding:13px 22px;border-radius:10px;background:#b3182d;color:#fff;font-weight:600;text-decoration:none">${esc(button.text)}</a></p>${p(after, "font-size:14px;color:#6b4a4e")}</div>`;
  try {
    const res = await fetch(MAIL_API, {
      method: "POST",
      headers: { Authorization: `Bearer ${env("RESEND_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [to], subject, html, text: [...lines, `${button.text}: ${button.url}`, after].join("\n\n"), ...(replyTo ? { reply_to: replyTo } : {}) }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) console.error("email refused", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error("email failed", e);
    return false;
  }
}

/** Anyone: ask for an invite. A repeat gets the same answer as a first request, so the form gives nothing away. */
async function askForInvite(b: Record<string, unknown>) {
  if (b.website) return answer({ asked: true }); // a hidden box that only bots fill in
  const text = (v: unknown) => (typeof v === "string" ? v : "");
  const key = serverKey();
  const { ok, data } = await rpc("ask", { who: text(b.name), email: text(b.email), note: text(b.note) }, { apikey: key, Authorization: `Bearer ${key}` });
  if (!ok) throw new Error(`ask: ${data?.message}`);
  if (data.problem) return answer({ problem: data.problem });
  if (data.new) {
    const note = text(b.note).trim().slice(0, 500);
    await send(HOST_EMAIL, `${data.name} would like a Two Sugars invite`, [`${data.name} (${data.email}) asked for a shelf on Two Sugars.`, ...(note ? [`They wrote:\n${note}`] : [])],
      { text: "Approve or decline", url: `${SITE}#/us` }, "You'll find the request under “Other couples”. Approving emails them an invite link. To ask them something first, reply to this email.", data.email);
  }
  return answer({ asked: true });
}

/** The host: approve a request. The database checks who is asking, from the same device key the app uses. */
async function approve(b: Record<string, unknown>, req: Request) {
  const as = { apikey: req.headers.get("apikey") ?? "", "x-two-sugars": req.headers.get("x-two-sugars") ?? "" };
  const { ok, status, data } = await rpc("approve", { request: b.id }, as);
  if (!ok) return answer({ message: data?.message ?? "" }, status);
  if (data.problem) return answer({ problem: data.problem });
  const url = `${SITE}#/invite/${data.invite}`;
  const sent = await send(data.email, "Your Two Sugars invite", [`Hi ${data.name},`, "Your invite to Two Sugars is ready. It’s a book for two of the coffee shops around you: find them, try them, and keep what you loved.", "Open the link to add your names, pick a shelf name and choose a PIN. Your partner then signs in with the same shelf name and PIN."],
    { text: "Set up our shelf", url }, "The link works once, for 30 days. If you didn’t ask for this, you can ignore it.");
  if (!sent) return answer({ sent: false, invite: data.invite, email: data.email });
  await rpc("drop_request", { request: b.id }, as);
  return answer({ sent: true, email: data.email });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: HEADERS });
  if (req.method !== "POST") return answer({ message: "Not here" }, 405);
  try {
    const raw = await req.text();
    if (raw.length > 5000) return answer({ message: "Too long" }, 413);
    const body = JSON.parse(raw);
    if (body?.do === "ask") return await askForInvite(body);
    if (body?.do === "approve") return await approve(body, req);
    return answer({ message: "Not here" }, 400);
  } catch (e) {
    console.error(e);
    return answer({ message: "Something went wrong" }, e instanceof SyntaxError ? 400 : 500);
  }
});
