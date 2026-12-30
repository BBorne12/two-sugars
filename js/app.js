import { MOODS } from './challenges.js';
import { MAX_PHOTOS, challengeFor, cleanLog, makeBook, mergeLogs, newId, pickChallenges, rankShops, slim, tally, usedIn } from './book.js';
import { findShops, searchPlaces, townAt, whereAmI } from './places.js';
import * as store from './store.js';
import * as cloud from './cloud.js';
import { makeSync } from './sync.js';
import { COVERS, coverArt, cup, icon, logo, mug, tableScene } from './art.js';
import { scratchPanel } from './scratch.js';

const $ = (sel, root = document) => root.querySelector(sel);
const app = $('#app');
const state = store.load();
const ui = { logging: '', base: null, photos: [], fresh: new Map(), adding: null, saving: false, urls: [], drawn: '', status: '', mailed: '' };
const live = () => state.books.filter((b) => !b.deleted);
const pageKey = (book, page) => `${book.id}/${page.id}`;

const REACH = [
  { m: 1600, name: 'Walkable', far: ['a mile', '1.6 km'] },
  { m: 8000, name: 'Short drive', far: ['5 miles', '8 km'] },
  { m: 24000, name: 'Worth the trip', far: ['15 miles', '24 km'] },
];
const draft = { place: null, reach: 8000, count: 12, skipChains: true };

// ---- Small helpers ----

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
const save = () => {
  try {
    store.save(state);
    nudge();
  } catch {
    toast('This device is out of space, so that change wasn’t saved.');
  }
};
const go = (hash) => {
  if (location.hash === hash) render();
  else location.hash = hash;
};
const useMiles = /-(US|GB|LR|MM)\b/i.test(navigator.language);
const far = (r) => r.far[useMiles ? 0 : 1];
const distance = (m) => {
  const v = useMiles ? m / 1609.34 : m / 1000;
  return `${v < 0.1 ? '0.1' : v < 10 ? v.toFixed(1) : Math.round(v)} ${useMiles ? 'mi' : 'km'}`;
};
const today = () => {
  const d = new Date();
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
};
const niceDate = (s) => {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' });
};
const DAYS = { Mo: 'Mon', Tu: 'Tue', We: 'Wed', Th: 'Thu', Fr: 'Fri', Sa: 'Sat', Su: 'Sun', PH: 'Holidays' };
const niceHours = (h) =>
  h && h.length < 130
    ? h.split(/;\s*/).map((x) => esc(x.replace(/\b(Mo|Tu|We|Th|Fr|Sa|Su|PH)\b/g, (d) => DAYS[d]).replace(/,(?=\S)/g, ', '))).join('<br>')
    : '';
const mapsUrl = (book, s) => {
  const where = [s.name, s.street, s.city || book.label].filter(Boolean).join(', ');
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(where)}`;
};
const doneCount = (b) => b.pages.filter((p) => p.status === 'done').length;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

let toastTimer;
function toast(text) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 5000);
}

function ask(text, yes) {
  const d = $('#ask');
  $('#ask-text').textContent = text;
  $('#ask-yes').textContent = yes;
  d.returnValue = 'no';
  d.showModal();
  return new Promise((resolve) => d.addEventListener('close', () => resolve(d.returnValue === 'yes'), { once: true }));
}

const cups = (n, who) =>
  `<span class="cups" role="img" aria-label="${esc(who)}: ${n ? `${n} out of 5 cups` : 'no rating'}">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'on' : ''}">${mug()}</i>`).join('')}</span>`;

// ---- Views ----

function header() {
  $('#top').innerHTML = `<a class="brand" href="#/">${logo()}<span>Two Sugars</span></a>
    ${state.names ? '<nav><a href="#/new">New book</a><a href="#/us">Us</a></nav>' : ''}`;
}

function welcome() {
  return `<section class="hero">
    <div class="hero-text">
      <h1 tabindex="-1">A coffee date is hiding under every page</h1>
      <p>Make a scratch-off book from the coffee shops around you. Pick a page, scratch it together, then go and do what it says.</p>
      <form id="names-form" class="names">
        <label for="name-a">Your name<input id="name-a" name="a" maxlength="30" autocomplete="given-name" required></label>
        <label for="name-b">Your partner’s name<input id="name-b" name="b" maxlength="30" autocomplete="off" required></label>
        <button>Start our shelf</button>
      </form>
      <p class="small">${cloud.cloudReady ? 'Already have a shelf on another device? <a href="#/account/in">Sign in</a>' : 'Did your partner send you a book? <a href="#/us">Open their link</a>'}</p>
    </div>
    <div class="hero-art">${tableScene()}</div>
  </section>`;
}

const cover = (b) => {
  const c = COVERS[b.cover];
  const n = doneCount(b);
  return `<a class="cover" href="#/book/${b.id}" style="--bg:${c.bg};--on:${c.ink};--spine:${c.spine}">
    <span class="cover-art">${coverArt(b.cover)}</span>
    <strong>${esc(b.label)}</strong>
    <span class="cover-sub">${n === b.pages.length ? 'Every date done' : `${n} of ${plural(b.pages.length, 'date')} done`}</span>
  </a>`;
};

function shelf() {
  const [a, b] = state.names;
  const books = live().reverse();
  const open = books.flatMap((bk) => bk.pages.filter((p) => p.status === 'open').map((p) => ({ bk, p })));
  const t = tally(live(), state.names);
  const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(display-mode: standalone)').matches;
  return `<section class="wrap">
    <h1 tabindex="-1">${esc(a)} and ${esc(b)}’s shelf</h1>
    ${syncLine()}
    ${open
      .map(
        ({ bk, p }) => `<a class="due" href="#/book/${bk.id}/${p.id}">
        <span><b>You scratched it, so you’re doing it</b>${esc(challengeFor(p, bk.names).title)} at ${esc(p.shop.name)}, ${esc(bk.label)}</span><span class="go">Open page</span></a>`,
      )
      .join('')}
    <div class="shelf">${books.map(cover).join('')}
      <a class="cover blank" href="#/new"><span class="plus" aria-hidden="true">+</span><strong>${books.length ? 'New book' : 'Make your first book'}</strong><span class="cover-sub">Near home, or wherever you’re headed</span></a>
    </div>
    ${
      t.dates
        ? `<h2>So far</h2><dl class="tally">
        <div><dt>Dates done</dt><dd>${t.dates}</dd></div>
        <div><dt>Places</dt><dd>${t.towns}</dd></div>
        ${state.names.map((n, i) => `<div><dt>${esc(n)}’s average</dt><dd>${t.averages[i] ? t.averages[i].toFixed(1) : 'None yet'}</dd></div>`).join('')}
        ${t.best ? `<div class="wide"><dt>Favorite so far</dt><dd><a href="#/book/${t.best.book.id}/${t.best.id}">${esc(t.best.shop.name)}</a></dd></div>` : ''}
      </dl>`
        : ''
    }
    ${touch && books.length ? `<p class="tip">Want it to open like an app? In your browser’s share or menu button, choose “Add to Home Screen”.${cloud.cloudReady ? ' You’ll sign in once more there.' : ''}</p>` : ''}
  </section>`;
}

function newBook() {
  const radio = (name, value, on, title, sub) =>
    `<label class="pick"><input type="radio" name="${name}" value="${value}" ${on ? 'checked' : ''}><span><b>${title}</b>${sub}</span></label>`;
  return `<section class="wrap narrow">
    <h1 tabindex="-1">Make a new book</h1>
    <form id="book-form">
      <fieldset><legend>Where will you be?</legend>
        <div id="place">${placePicker()}</div>
      </fieldset>
      <fieldset><legend>How far will you go?</legend>
        <div class="picks">${REACH.map((r) => radio('reach', r.m, draft.reach === r.m, r.name, `Within ${far(r)}`)).join('')}</div>
      </fieldset>
      <fieldset><legend>How many dates?</legend>
        <div class="picks">${[[6, 'A weekend away'], [12, 'One a month'], [24, 'Two a month']].map(([n, sub]) => radio('count', n, draft.count === n, n, sub)).join('')}</div>
      </fieldset>
      <label class="check"><input type="checkbox" id="skip-chains" name="skipChains" ${draft.skipChains ? 'checked' : ''}><span><b>Skip the big chains</b>Independent coffee shops only</span></label>
      <p id="problem" class="problem" role="alert"></p>
      <button class="big" id="make">Make our book</button>
    </form>
  </section>`;
}

function placePicker() {
  if (draft.place)
    return `<p class="chosen">${icon('pin')}<span><b>${esc(draft.place.name)}</b>${esc(draft.place.detail || '')}</span><button type="button" class="quiet" data-act="clear-place">Change</button></p>`;
  return `<button type="button" class="soft" data-act="near-me">${icon('pin')}Use where we are now</button>
    <label for="place-search">Or search for a city, neighborhood or hotel<input id="place-search" type="search" autocomplete="off" placeholder="Lisbon, Portugal"></label>
    <ul id="found" class="found"></ul>
    <p class="small">Your location goes only to OpenStreetMap search services, to look up shops.</p>`;
}

const hints = (book, page, ch) =>
  [
    [ch.mood, MOODS[ch.mood]],
    ['clock', ch.mins >= 60 ? (ch.mins % 60 ? `${Math.floor(ch.mins / 60)} hr ${ch.mins % 60} min` : `${ch.mins / 60} hr`) : `${ch.mins} min`],
    ['coin', ch.extra ? 'A little extra' : 'Just coffee'],
    ['pin', distance(page.shop.dist)],
  ]
    .map(([i, t]) => `<li>${icon(i)}${esc(t)}</li>`)
    .join('');

function pageCard(book, page, i) {
  const ch = challengeFor(page, book.names);
  const href = `#/book/${book.id}/${page.id}`;
  if (page.status === 'sealed')
    return `<li><a class="leaf sealed" href="${href}"><span class="num">${i + 1}</span><ul class="hints">${hints(book, page, ch)}</ul></a></li>`;
  if (page.status === 'open')
    return `<li><a class="leaf open" href="${href}"><span class="tag">Scratched</span><b>${esc(ch.title)}</b><span>${esc(page.shop.name)}</span></a></li>`;
  const stars = page.log.stars.filter(Boolean);
  return `<li><a class="leaf done" href="${href}"><span class="thumb" ${page.log.photos[0] ? `data-photo="${page.log.photos[0]}"` : ''}>${thumbArt(i)}</span>
    <b>${esc(page.shop.name)}</b><span>${stars.length ? `${(stars.reduce((x, y) => x + y, 0) / stars.length).toFixed(1)} of 5 cups` : esc(niceDate(page.log.date))}</span></a></li>`;
}

const thumbArt = (i) =>
  `<svg viewBox="0 0 200 130" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="200" height="130" fill="#b4182d"/>${cup(i % 2 ? 78 : 122, 74, 62, { kind: i % 3 ? 'latte' : 'black', turn: 30 + i * 47 })}</svg>`;

function bookView(book) {
  const c = COVERS[book.cover];
  const left = book.pages.filter((p) => p.status === 'sealed').length;
  const n = doneCount(book);
  const reach = REACH.find((r) => r.m === book.radius);
  return `<section class="bookband" style="--bg:${c.bg};--on:${c.ink}">
      <div class="wrap">
        <div><h1 tabindex="-1">${esc(book.label)}</h1>
          <p>${plural(book.pages.length, 'coffee date')}${reach ? ` within ${far(reach)}` : ''}. ${n ? `${n} done, ${left} still sealed.` : 'Pick a page by its hints, or let chance decide.'}</p>
          <div class="bar" role="img" aria-label="${n} of ${book.pages.length} done"><i style="width:${(100 * n) / book.pages.length}%"></i></div>
          <div class="row">${left ? '<button data-act="surprise" class="onband">Pick one for us</button>' : ''}<button data-act="share" class="ghost">Share this book</button></div>
        </div>
        <div class="band-art">${coverArt(book.cover)}</div>
      </div>
    </section>
    <section class="wrap">
      <ol class="leaves">${book.pages.map((p, i) => pageCard(book, p, i)).join('')}</ol>
      <p class="end"><button class="textbtn" data-act="delete-book">Delete this book</button></p>
    </section>`;
}

function shopSide(book, page) {
  const s = page.shop;
  const hours = niceHours(s.hours);
  return `<h1 tabindex="-1">${esc(s.name)}</h1>
    <p class="addr">${[s.street, s.city || book.label].filter(Boolean).map(esc).join(', ')}<br>${distance(s.dist)} from where you made this book</p>
    ${hours ? `<p class="hours"><b>Listed hours</b>${hours}</p>` : ''}
    <div class="row"><a class="btn" href="${esc(mapsUrl(book, s))}" target="_blank" rel="noopener">Directions and hours</a>${s.web ? `<a class="btn quiet" href="${esc(s.web)}" target="_blank" rel="noopener">Website</a>` : ''}</div>`;
}

function sealedView(book, page, i) {
  const ch = challengeFor(page, book.names);
  return `<div class="side"><p class="tag">Sealed</p><h1 tabindex="-1">Date ${i + 1}</h1>
      <ul class="hints large">${hints(book, page, ch)}${ch.bring ? `<li>${icon('bag')}Bring ${esc(ch.bring)}</li>` : ''}</ul>
      <p>The shop and the challenge are under the foil. Once you scratch it, you’re doing it.</p>
      <button class="textbtn" data-act="reveal">Reveal without scratching</button></div>
    <div class="side scratch"><div class="under" inert aria-hidden="true"><h2>${esc(ch.title)}</h2><p>${esc(ch.text)}</p><p class="at">at <b>${esc(page.shop.name)}</b></p></div>
      <canvas id="foil" aria-hidden="true"></canvas></div>`;
}

function openView(book, page) {
  const ch = challengeFor(page, book.names);
  const vetoes = book.names.map((n, i) => (book.vetoes[i] ? '' : `<button class="textbtn" data-act="veto" data-who="${i}">Use ${esc(n)}’s veto</button>`)).join('');
  return `<div class="side">${shopSide(book, page)}
      <p class="end"><button class="textbtn" data-act="swap">Closed or can’t go? Swap the shop</button></p></div>
    <div class="side"><p class="tag">${MOODS[ch.mood]}</p><h2 class="dare">${esc(ch.title)}</h2><p class="text">${esc(ch.text)}</p>
      ${ch.bring ? `<p class="bring">${icon('bag')}Bring ${esc(ch.bring)}</p>` : ''}
      <button class="big" data-act="log">We did it</button>
      <p class="end">${vetoes ? `${vetoes}<span class="small">One veto each per book, for a new challenge.</span>` : '<span class="small">Both vetoes are spent. You’re doing this one.</span>'}</p></div>`;
}

function logView(book, page) {
  const log = page.log || cleanLog({ date: today(), again: true });
  const person = (i) => `<fieldset class="person"><legend>${esc(book.names[i])}</legend>
      <label for="order-${i}">What did you order?<input id="order-${i}" name="order${i}" maxlength="120" value="${esc(log.orders[i])}"></label>
      <div class="rate" role="radiogroup" aria-label="${esc(book.names[i])}’s rating">${[1, 2, 3, 4, 5]
        .map((n) => `<label><input type="radio" name="stars${i}" value="${n}" ${log.stars[i] === n ? 'checked' : ''}><span>${mug()}</span><em>${plural(n, 'cup')}</em></label>`)
        .join('')}</div></fieldset>`;
  return `<form id="log-form" class="logform">
      <div class="side"><h1 tabindex="-1">How was it?</h1><p>${esc(challengeFor(page, book.names).title)} at ${esc(page.shop.name)}</p>
        <div class="prints" id="prints">${prints()}</div>
        <label for="date">Date<input type="date" id="date" name="date" value="${esc(log.date)}" max="${today()}"></label></div>
      <div class="side">${person(0)}${person(1)}
        <label for="note">What do you want to remember?<textarea id="note" name="note" rows="4" maxlength="2000">${esc(log.note)}</textarea></label>
        <label class="check"><input type="checkbox" id="again" name="again" ${log.again ? 'checked' : ''}><span><b>We’d go back</b></span></label>
        <div class="row"><button class="big">Save this date</button><button type="button" class="quiet" data-act="cancel-log">Cancel</button></div></div>
    </form>`;
}

/** The photos in the form, plus a space to add another. */
function prints() {
  const n = ui.photos.length;
  return `${ui.photos.map((id, i) => `<span class="shot"><span class="frame" data-photo="${id}"></span><button type="button" class="off" data-act="drop-photo" data-id="${id}" aria-label="Remove photo ${i + 1}">×</button></span>`).join('')}
    ${n < MAX_PHOTOS ? `<label class="shot add" for="photo"><span class="empty">${n ? 'Add another' : 'Add a photo of the two of you'}</span><input type="file" id="photo" accept="image/*" multiple></label>` : ''}`;
}

function doneView(book, page, i) {
  const ch = challengeFor(page, book.names);
  const { log, shop } = page;
  const more = book.pages.some((p) => p.status === 'sealed');
  const [first, ...others] = log.photos;
  return `<div class="side"><div class="print" ${first ? `data-photo="${first}"` : ''}>${thumbArt(i)}</div>
      ${others.length ? `<div class="strip">${others.map((id) => `<span class="frame" data-photo="${id}"></span>`).join('')}</div>` : ''}
      <h1 tabindex="-1">${esc(shop.name)}</h1><p class="addr">${[niceDate(log.date), shop.city || book.label].filter(Boolean).map(esc).join(', ')}</p>
      ${log.again ? `<p class="bring">${icon('check')}We’d go back</p>` : ''}</div>
    <div class="side"><p class="tag">${MOODS[ch.mood]}</p><h2 class="dare">${esc(ch.title)}</h2><p class="text">${esc(ch.text)}</p>
      <dl class="scores">${book.names.map((n, k) => `<div><dt>${esc(n)}</dt><dd>${cups(log.stars[k], n)}${log.orders[k] ? `<span>${esc(log.orders[k])}</span>` : ''}</dd></div>`).join('')}</dl>
      ${log.note ? `<blockquote>${esc(log.note)}</blockquote>` : ''}
      <div class="row">${more ? '<button data-act="surprise">Pick our next one</button>' : ''}<button class="quiet" data-act="log">Edit</button><a class="btn quiet" href="${esc(mapsUrl(book, shop))}" target="_blank" rel="noopener">Map</a></div></div>`;
}

function pageView(book, page) {
  const i = book.pages.indexOf(page);
  const c = COVERS[book.cover];
  const inner =
    ui.logging === pageKey(book, page) ? logView(book, page)
    : page.status === 'sealed' ? sealedView(book, page, i)
    : page.status === 'open' ? openView(book, page)
    : doneView(book, page, i);
  return `<section class="wrap"><p class="crumb"><a href="#/book/${book.id}">Back to ${esc(book.label)}</a><span>Page ${i + 1} of ${book.pages.length}</span></p>
    <div class="spread" style="--bg:${c.bg}">${inner}</div></section>`;
}

function us() {
  const [a, b] = state.names || ['', ''];
  const deleted = state.books.filter((x) => x.deleted);
  return `<section class="wrap narrow"><h1 tabindex="-1">The two of you</h1>
    ${accountPanel()}
    ${
      state.names
        ? `<form id="names-form" class="panel"><h2>Names</h2><div class="pair">
        <label for="name-a">First name<input id="name-a" name="a" maxlength="30" value="${esc(a)}" required></label>
        <label for="name-b">Second name<input id="name-b" name="b" maxlength="30" value="${esc(b)}" required></label></div><button>Save names</button></form>`
        : ''
    }
    ${
      deleted.length
        ? `<div class="panel"><h2>Deleted books</h2><ul class="trash">${deleted.map((x) => `<li><span><b>${esc(x.label)}</b>${doneCount(x)} of ${plural(x.pages.length, 'date')} done</span><button class="quiet" data-act="bring-back" data-id="${x.id}">Bring back</button></li>`).join('')}</ul></div>`
        : ''
    }
    <form id="link-form" class="panel"><h2>Open a shared book</h2>
      <p>Paste a book link someone sent you. If you already have that book, their ratings and notes are added to yours.</p>
      <label for="link">Book link<input id="link" name="link" autocomplete="off" required></label><button>Open book</button></form>
    <div class="panel"><h2>Keep a backup</h2>
      <p>${cloud.cloudReady ? 'A file with every book, note and photo, to keep somewhere of your own. Saving one or two a year is plenty.' : 'Your books and photos live on this device, not on a server. Save a backup file now and then, or use one to move to a new phone.'}</p>
      <div class="row">${state.books.length ? '<button data-act="backup">Save a backup</button>' : ''}<label class="btn quiet" for="restore">Restore a backup<input type="file" id="restore" accept=".json,application/json"></label></div></div>
  </section>`;
}

// ---- Your account ----

const STATUS = {
  '': 'Checking your account…',
  busy: 'Saving to your account…',
  ok: 'Saved to your account, on every device',
  offline: 'No connection. This device will catch up when it’s back.',
  error: 'Couldn’t sync just now. We’ll keep trying.',
  signed_out: 'Sign in again to keep syncing.',
};
const statusText = () => `<p class="small status" role="status">${STATUS[ui.status]}</p>`;

function syncLine() {
  if (!cloud.cloudReady) return '';
  if (cloud.signedIn()) return statusText();
  const known = cloud.session()?.user;
  return `<a class="due keep" href="#/account${known ? '/in' : ''}"><span><b>${known ? 'You’ve been signed out' : 'This shelf is only on this device'}</b>${known ? 'Sign in again to keep your devices in sync.' : 'Make an account to keep it for good and open it anywhere.'}</span><span class="go">${known ? 'Sign in' : 'Set it up'}</span></a>`;
}

function accountPanel() {
  if (!cloud.cloudReady) return '';
  if (!cloud.signedIn())
    return `<div class="panel"><h2>Your account</h2><p>One account for the two of you keeps your books and photos on every device.</p><div class="row"><a class="btn" href="#/account">Make an account</a><a class="btn quiet" href="#/account/in">Sign in</a></div></div>`;
  return `<div class="panel"><h2>Your account</h2><p>Signed in as <b>${esc(cloud.session().user.email)}</b>. Sign in with the same email and password on any other phone, tablet or computer.</p>${statusText()}
    <div class="row"><button class="quiet" data-act="sync-now">Sync now</button><a class="btn quiet" href="#/account/password">Change password</a><button class="textbtn" data-act="sign-out">Sign out on this device</button></div></div>`;
}

function account(sub) {
  const shell = (title, body) => `<section class="wrap narrow"><h1 tabindex="-1">${title}</h1>${body}</section>`;
  const problem = '<p id="problem" class="problem" role="alert"></p>';
  const show = '<label class="check"><input type="checkbox" id="show-password"><span>Show password</span></label>';
  if (ui.mailed)
    return shell('Check your email', `<div class="panel"><p>We sent a link to <b>${esc(ui.mailed)}</b>. Open it to finish, then come back here. It can take a few minutes, and it may land in spam.</p><div class="row"><a class="btn" href="#/account/in" data-act="mail-done">I’ve opened it</a></div></div>`);
  if (sub === 'password' && cloud.signedIn())
    return shell('Choose a new password', `<form id="password-form" class="panel"><input type="hidden" autocomplete="username" value="${esc(cloud.session().user.email)}"><label for="password">New password<input id="password" name="password" type="password" autocomplete="new-password" minlength="8" required></label>${show}${problem}<button>Save password</button></form>`);
  const creating = sub !== 'in' && !cloud.session()?.user;
  return shell(
    creating ? 'Keep your shelf for good' : 'Sign in to your shelf',
    `<form id="account-form" class="panel" data-mode="${creating ? 'new' : 'in'}">
      <p>${creating ? 'Make one account for the two of you. Use the same email and password on every device you own, and your books, notes and photos will all be there.' : 'Use the email and password the two of you share.'}</p>
      <label for="email">Email<input id="email" name="email" type="email" autocomplete="username" value="${esc(cloud.session()?.user?.email || '')}" required></label>
      <label for="password">Password<input id="password" name="password" type="password" autocomplete="${creating ? 'new-password' : 'current-password'}" ${creating ? 'minlength="8"' : ''} required></label>
      ${show}${problem}
      <button class="big" id="account-go">${creating ? 'Make our account' : 'Sign in'}</button>
      <p class="end"><a href="#/account${creating ? '/in' : ''}">${creating ? 'We already have an account' : 'Make a new account'}</a>${creating ? `<a href="${live().length ? '#/' : '#/new'}">Not now</a>` : '<button type="button" class="textbtn" data-act="forgot">Forgot the password?</button>'}</p>
    </form>`,
  );
}

const missing = () => `<section class="wrap narrow"><h1 tabindex="-1">That page isn’t here</h1><p>It may have been deleted, or it’s on your other phone. Ask for a new link to it.</p><a class="btn" href="#/">Back to the shelf</a></section>`;

// ---- Routing ----

const route = () => location.hash.replace(/^#\/?/, '').split('/');
function current() {
  const [kind, id, pid] = route();
  const book = kind === 'book' ? live().find((b) => b.id === id) : null;
  return { kind, book, page: book?.pages.find((p) => p.id === pid) || null, pid };
}

async function render({ keepScroll = false } = {}) {
  const { kind, book, page, pid } = current();
  if (kind === 'join') return join(route()[1]);
  for (const u of ui.urls.splice(0)) URL.revokeObjectURL(u);
  header();
  let html;
  if (kind === 'us') html = us();
  else if (kind === 'account' && cloud.cloudReady) html = account(route()[1]);
  else if (!state.names) html = welcome();
  else if (kind === 'new') html = newBook();
  else if (kind === 'book') html = !book || (pid && !page) ? missing() : page ? pageView(book, page) : bookView(book);
  else html = shelf();
  app.innerHTML = html;
  ui.drawn = JSON.stringify([page, book?.names]);
  document.title = book ? `${book.label} · Two Sugars` : 'Two Sugars';
  if (!keepScroll) {
    scrollTo(0, 0);
    $('h1', app)?.focus({ preventScroll: true });
  }
  showPhotos();
  const foil = $('#foil');
  if (foil) {
    await document.fonts?.load('30px Caprasimo').catch(() => {});
    if (foil.isConnected) scratchPanel(foil, () => foil.isConnected && actions.reveal());
  }
}

/** A photo from this device, or from your account (then kept here for next time). */
async function findPhoto(id) {
  const here = ui.fresh.get(id) || (await store.getPhoto(id).catch(() => null));
  if (here || !cloud.cloudReady || !cloud.signedIn()) return here || null;
  const text = await cloud.fetchPhoto(id).catch(() => null);
  if (!text) return null;
  const blob = store.fromBase64(text);
  store.putPhoto(id, blob).catch(() => {});
  return blob;
}

const showPhotos = () =>
  Promise.all(
    [...app.querySelectorAll('[data-photo]')].map(async (el) => {
      const blob = await findPhoto(el.dataset.photo);
      if (blob && el.isConnected) fillPhoto(el, blob);
    }),
  );
function fillPhoto(el, blob) {
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  img.alt = 'Your photo from this date';
  ui.urls.push(img.src);
  el.replaceChildren(img);
}

async function join(text) {
  try {
    const book = await store.unpackBook(text);
    const isNew = store.addBook(state, book);
    save();
    history.replaceState(null, '', `#/book/${book.id}`);
    render();
    toast(isNew ? `Added your ${book.label} book.` : `Your ${book.label} book is up to date.`);
  } catch {
    history.replaceState(null, '', '#/');
    render();
    toast('That book link looks incomplete. Ask for it again and copy the whole thing.');
  }
}

// ---- Actions ----

function touch(page, changes) {
  Object.assign(page, changes, { at: Date.now() });
  save();
}

function reveal(book, page) {
  if (page.status !== 'sealed') return;
  touch(page, { status: 'open' });
  render();
}

async function share(book) {
  const url = `${location.origin}${location.pathname}#/join/${await store.packBook(book)}`;
  const onPhone = matchMedia('(pointer: coarse)').matches;
  try {
    if (onPhone && navigator.share) await navigator.share({ title: `Our ${book.label} coffee book`, url });
    else {
      await navigator.clipboard.writeText(url);
      toast('Link copied. It carries the pages, ratings and notes. Photos stay on this device.');
    }
  } catch (e) {
    if (e.name !== 'AbortError') toast('Couldn’t share the link from this browser.');
  }
}

async function swap(book, page, btn) {
  const others = () => usedIn(live()).shops;
  book.spare = book.spare.filter((s) => !others().has(s.id));
  if (!book.spare.length) {
    btn.disabled = true;
    btn.textContent = 'Looking for another shop…';
    try {
      const found = await findShops(book, book.radius);
      ({ book, page } = current());
      if (!page) return;
      book.spare = rankShops(found, { skipChains: book.skipChains, exclude: others() }).slice(0, 12).map(slim);
    } catch {
      toast('Couldn’t reach the shop search. Check your connection and try again.');
      return render({ keepScroll: true });
    }
  }
  if (!book.spare.length) {
    toast('There are no unused shops left within this book’s range.');
    return render({ keepScroll: true });
  }
  book.gone.push(page.shop.id);
  touch(page, { shop: book.spare.shift() });
  render();
  toast(`New shop: ${page.shop.name}`);
}

const actions = {
  'clear-place'() {
    draft.place = null;
    $('#place').innerHTML = placePicker();
    $('#place-search').focus();
  },
  async 'near-me'(btn) {
    const label = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = 'Finding you…';
    $('#problem').textContent = '';
    try {
      const at = await whereAmI();
      const town = await townAt(at);
      draft.place = { ...at, label: town || 'Near us', name: 'Where we are now', detail: town };
      if ($('#place')) $('#place').innerHTML = placePicker();
    } catch (e) {
      btn.disabled = false;
      btn.innerHTML = label;
      if ($('#problem')) $('#problem').textContent = e.message;
    }
  },
  choose(btn) {
    draft.place = JSON.parse(btn.dataset.place);
    $('#problem').textContent = '';
    $('#place').innerHTML = placePicker();
  },
  wider() {
    draft.reach = REACH[REACH.findIndex((r) => r.m === draft.reach) + 1].m;
    $(`[name=reach][value="${draft.reach}"]`).checked = true;
    $('#book-form').requestSubmit();
  },
  surprise() {
    const { book } = current();
    const sealed = book.pages.filter((p) => p.status === 'sealed');
    go(`#/book/${book.id}/${sealed[Math.floor(Math.random() * sealed.length)].id}`);
  },
  share: () => share(current().book),
  async 'delete-book'() {
    const { book } = current();
    if (!(await ask(`Take your ${book.label} book off the shelf? You can bring it back from the “Us” page.`, 'Delete book'))) return;
    const now = state.books.find((b) => b.id === book.id);
    if (now) now.deleted = Date.now();
    save();
    go('#/');
  },
  'bring-back'(btn) {
    state.books.find((b) => b.id === btn.dataset.id).deleted = 0;
    save();
    go(`#/book/${btn.dataset.id}`);
  },
  reveal() {
    const { book, page } = current();
    if (page) reveal(book, page);
  },
  async veto(btn) {
    const who = Number(btn.dataset.who);
    if (!(await ask(`Use ${current().book.names[who]}’s only veto in this book?`, 'Use the veto'))) return;
    const { book, page } = current();
    if (!page || page.status !== 'open' || book.vetoes[who]) return toast('That page just changed on your other device.');
    const used = usedIn(live()).challenges;
    book.vetoes[who] = page.id;
    touch(page, { ch: pickChallenges(1, used)[0] });
    render();
    toast('Vetoed. Here’s your new challenge.');
  },
  swap(btn) {
    const { book, page } = current();
    return swap(book, page, btn);
  },
  log() {
    const { book, page } = current();
    ui.logging = pageKey(book, page);
    ui.base = structuredClone(page.log);
    ui.photos = [...(page.log?.photos || [])];
    ui.fresh.clear();
    render();
  },
  'drop-photo'(btn) {
    ui.photos = ui.photos.filter((id) => id !== btn.dataset.id);
    ui.fresh.delete(btn.dataset.id);
    drawPrints();
  },
  'sync-now': () => runSync(),
  'mail-done'() {
    ui.mailed = '';
  },
  async forgot() {
    const email = $('#email');
    if (!email.reportValidity()) return;
    try {
      await cloud.forgotPassword(email.value.trim());
      ui.mailed = email.value.trim();
      render();
    } catch (e) {
      $('#problem').textContent = cloud.plain(e);
    }
  },
  async 'sign-out'() {
    await runSync();
    const left = await sync.pending();
    const text = left ? 'Some changes on this device haven’t reached your account yet. Sign out and lose them?' : 'Sign out on this device? Your books stay safe in your account.';
    if (!(await ask(text, 'Sign out'))) return;
    await alone(async () => {
      await cloud.signOut();
      await emptyDevice();
    });
    go('#/');
    render();
  },
  'cancel-log'() {
    ui.logging = '';
    render();
  },
  async backup(btn) {
    btn.disabled = true;
    const a = document.createElement('a');
    const { file, missing: lost } = await store.backup(state, findPhoto);
    if (lost) toast(`${plural(lost, 'photo')} couldn’t be reached, so the backup doesn’t include ${lost === 1 ? 'it' : 'them'}.`);
    a.href = URL.createObjectURL(file);
    a.download = `two-sugars-${today()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    btn.disabled = false;
  },
};

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-act]');
  if (btn) actions[btn.dataset.act]?.(btn);
});

const forms = {
  'names-form'(data) {
    const names = [data.get('a').trim(), data.get('b').trim()];
    if (!names[0] || !names[1]) return toast('Add both names first.');
    const first = !state.names;
    if (state.names)
      for (const b of state.books) b.names = b.names.map((n) => (state.names.includes(n) ? names[state.names.indexOf(n)] : n));
    state.names = names;
    state.namesAt = Date.now();
    save();
    if (first) go(cloud.cloudReady && !cloud.signedIn() ? '#/account' : live().length ? '#/' : '#/new');
    else {
      render({ keepScroll: true });
      toast('Names saved.');
    }
  },
  'book-form': buildBook,
  'link-form'(data) {
    const text = data.get('link').trim().split('#/join/')[1];
    if (!text) return toast('That doesn’t look like a book link. Copy the whole link and try again.');
    return join(text);
  },
  'account-form': enterAccount,
  async 'password-form'(data) {
    try {
      await cloud.setPassword(data.get('password'));
      go('#/us');
      toast('Password saved. Use it on your other devices from now on.');
    } catch (e) {
      $('#problem').textContent = cloud.plain(e);
    }
  },
  async 'log-form'(data) {
    if (ui.saving) return;
    ui.saving = true;
    await ui.adding; // a photo picked a moment ago may still be on its way
    ui.saving = false;
    if (!ui.logging) return;
    for (const [id, blob] of ui.fresh) {
      try {
        await store.putPhoto(id, blob);
      } catch {
        ui.photos = ui.photos.filter((x) => x !== id);
        toast('A photo couldn’t be saved on this device, but everything else was.');
      }
    }
    const { book, page } = current();
    const { base, photos } = ui;
    closeForm();
    const mine = cleanLog({
        date: data.get('date'),
        orders: [data.get('order0').trim(), data.get('order1').trim()],
        stars: [Number(data.get('stars0')), Number(data.get('stars1'))],
        note: data.get('note').trim(),
        again: data.has('again'),
        photos,
      });
    // Your partner may have filled in their half while this form was open. Keep both.
    touch(page, { status: 'done', log: page.log ? mergeLogs(base, mine, page.log) : mine });
    render();
    if (book.pages.every((p) => p.status === 'done')) toast('That was the last page. You finished the whole book!');
  },
};

async function buildBook(data) {
  Object.assign(draft, { reach: Number(data.get('reach')), count: Number(data.get('count')), skipChains: data.has('skipChains') });
  const problem = $('#problem');
  const btn = $('#make');
  problem.textContent = '';
  if (!draft.place) {
    problem.textContent = 'Choose a place first.';
    return $('#place-search')?.focus();
  }
  btn.disabled = true;
  btn.textContent = `Finding coffee around ${draft.place.label}…`;
  const again = () => {
    btn.disabled = false;
    btn.textContent = 'Make our book';
  };
  let shops;
  try {
    shops = await findShops(draft.place, draft.reach);
  } catch {
    again();
    problem.textContent = 'Couldn’t reach the shop search. Check your connection and try again in a minute.';
    return;
  }
  const book = makeBook({ place: draft.place, radius: draft.reach, count: draft.count, skipChains: draft.skipChains, names: state.names, shops, books: live() });
  if (book.pages.length < 3) {
    again();
    const n = book.pages.length;
    const canGrow = draft.reach < REACH.at(-1).m;
    problem.innerHTML = `${n ? `Only ${plural(n, 'shop')}` : 'No unused shops'} turned up in that range. ${canGrow ? '<button type="button" class="textbtn" data-act="wider">Look farther out</button>' : draft.skipChains ? 'Try including the chains.' : 'Try a bigger town nearby.'}`;
    return;
  }
  state.books.push(book);
  save();
  navigator.storage?.persist?.();
  draft.place = null;
  go(`#/book/${book.id}`);
  if (book.pages.length < draft.count) toast(`We found ${plural(book.pages.length, 'shop')}, so this book has ${plural(book.pages.length, 'date')}.`);
}

document.addEventListener('submit', (e) => {
  const run = forms[e.target.id];
  if (!run) return;
  e.preventDefault();
  run(new FormData(e.target), e.target);
});

let searchTimer;
let searchTurn = 0;
document.addEventListener('input', (e) => {
  if (e.target.id !== 'place-search') return;
  clearTimeout(searchTimer);
  const text = e.target.value.trim();
  const turn = ++searchTurn;
  if (text.length < 3) return $('#found').replaceChildren();
  searchTimer = setTimeout(async () => {
    let places = [];
    let note = 'No places match that. Try adding the country or state.';
    try {
      places = await searchPlaces(text);
    } catch {
      note = 'Place search isn’t answering. Try again in a moment.';
    }
    const list = $('#found');
    if (turn !== searchTurn || !list) return;
    list.innerHTML = places.length
      ? places.map((p) => `<li><button type="button" data-act="choose" data-place="${esc(JSON.stringify(p))}"><b>${esc(p.name)}</b> ${esc(p.detail)}</button></li>`).join('')
      : `<li class="small">${note}</li>`;
  }, 350);
});

// Enter in the place search picks the first match instead of submitting the form.
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.target.id !== 'place-search') return;
  e.preventDefault();
  $('#found button')?.click();
});

document.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (e.target.id === 'show-password') $('#password').type = e.target.checked ? 'text' : 'password';
  if (e.target.id === 'photo' && file) ui.adding = addPhotos([...e.target.files]);
  if (e.target.id === 'restore' && file) {
    try {
      const n = await store.restore(state, file);
      save();
      go('#/');
      toast(`Restored ${plural(n, 'book')}.`);
    } catch (err) {
      e.target.value = '';
      toast(err instanceof SyntaxError ? 'That file isn’t a Two Sugars backup.' : err.message);
    }
  }
});

addEventListener('hashchange', () => {
  closeForm();
  render();
});
// Keep two open tabs from overwriting each other.
addEventListener('storage', (e) => {
  if (e.key !== 'two-sugars') return;
  Object.assign(state, store.load());
  refresh();
});

// ---- Syncing ----

function closeForm() {
  ui.logging = '';
  ui.base = null;
  ui.photos = [];
  ui.fresh.clear();
}
async function addPhotos(files) {
  await ui.adding; // one batch at a time
  const form = ui.logging;
  const label = $('.shot.add .empty');
  if (label) label.textContent = 'Adding…';
  for (const f of files.slice(0, MAX_PHOTOS - ui.photos.length)) {
    try {
      const blob = await store.shrink(f);
      if (ui.logging !== form) return; // the form was closed meanwhile
      const id = newId();
      ui.fresh.set(id, blob);
      ui.photos.push(id);
    } catch {
      toast('That photo couldn’t be opened. Try a JPEG or PNG.');
    }
  }
  drawPrints();
}
function drawPrints() {
  if (!$('#prints')) return;
  $('#prints').innerHTML = prints();
  showPhotos();
}

/** Redraw after a change from elsewhere, unless you're in the middle of something. */
function refresh() {
  const { kind, book, page } = current();
  const typing = app.contains(document.activeElement) && document.activeElement.matches('input, textarea');
  if (ui.logging || typing || $('#ask').open || ['new', 'account', 'join'].includes(kind)) return;
  if (page && ui.drawn === JSON.stringify([page, book.names])) return;
  render({ keepScroll: true });
}

const sync = makeSync({
  state,
  saveState: () => store.save(state),
  cloud,
  photos: { get: async (id) => { const blob = await store.getPhoto(id); return blob ? store.toBase64(blob) : null; } },
  meta: { load: store.loadMeta, save: store.saveMeta },
  onChange: refresh,
  onStatus(status, err) {
    if (err && status === 'error') console.warn('Sync:', err);
    ui.status = status;
    for (const el of document.querySelectorAll('.status')) el.textContent = STATUS[status];
    if (status === 'signed_out') refresh();
  },
});

// Tabs take turns, so two open tabs never sync over each other.
const alone = (run) => (navigator.locks ? navigator.locks.request('two-sugars-sync', run) : run());
const runSync = () => (cloud.cloudReady && cloud.signedIn() ? alone(() => (cloud.signedIn() ? sync.run() : false)) : Promise.resolve(false));

let nudgeTimer;
function nudge() {
  clearTimeout(nudgeTimer);
  nudgeTimer = setTimeout(runSync, 600);
}

async function emptyDevice() {
  closeForm();
  await store.clearDevice();
  Object.assign(state, { names: null, namesAt: 0, books: [] });
}

async function enterAccount(data, form) {
  const email = data.get('email').trim();
  const btn = $('#account-go');
  btn.disabled = true;
  $('#problem').textContent = '';
  try {
    if (form.dataset.mode === 'new' && !(await cloud.signUp(email, data.get('password')))) {
      ui.mailed = email;
      return render();
    }
    if (form.dataset.mode === 'in') await cloud.signIn(email, data.get('password'));
    await settleIn();
  } catch (e) {
    btn.disabled = false;
    if ($('#problem')) $('#problem').textContent = cloud.plain(e);
  }
}

/** Just signed in: match this device to the account, then show the shelf. */
async function settleIn() {
  ui.mailed = '';
  const uid = cloud.session().user.id;
  const meta = store.loadMeta();
  if (meta.uid && meta.uid !== uid) {
    if (!(await ask('This device still holds another account’s books. Remove them from this device and open this shelf instead?', 'Open this shelf'))) {
      cloud.forget();
      return go('#/');
    }
    await emptyDevice();
  }
  if (meta.uid !== uid) store.saveMeta({ uid, base: {}, sent: [] });
  const ok = await runSync();
  go('#/');
  toast(ok ? 'You’re signed in, and everything is up to date.' : 'You’re signed in. We’ll sync as soon as we can reach your account.');
}

addEventListener('online', runSync);
addEventListener('focus', runSync);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && runSync());
setInterval(() => document.visibilityState === 'visible' && runSync(), 20000);

async function start() {
  // Coming from a "confirm your email" or "reset your password" message.
  if (cloud.cloudReady && /^#(access_token|error|error_code)=/.test(location.hash)) {
    const hash = location.hash;
    history.replaceState(null, '', '#/');
    try {
      const type = await cloud.openEmailLink(hash);
      await settleIn();
      if (type === 'recovery' && cloud.signedIn()) go('#/account/password');
    } catch (e) {
      render();
      toast(cloud.plain(e));
    }
    return;
  }
  render();
  if (await store.upgradePhotos(state.books).catch(() => 0)) {
    save();
    refresh();
  }
  runSync();
}
start();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
