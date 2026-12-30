-- Two Sugars' tables. They live inside an existing Supabase project next to other apps, so everything
-- here is named two_sugars_* and nothing outside that name is touched, including the project's accounts.
--
-- Each couple has a shelf, opened with its name and a six-digit PIN. A device that types both gets its own
-- long random key, and sends it with every request in the x-two-sugars header. The key decides which shelf
-- a request is about, so no request can name somebody else's. No key, no access.
--
-- New shelves need an invite link, made by the host: the couple who run this copy of the app.
-- For the very first shelf on a fresh database, make the host's invite by hand with a long secret of your own:
--   insert into public.two_sugars_invites (fingerprint, host) values (public.two_sugars_hash('long-secret'), true);
-- then open the app at #/invite/long-secret
begin;

create table public.two_sugars_shelves (
  id uuid primary key default gen_random_uuid(),
  name text unique check (name ~ '^[[:alnum:]]+(-[[:alnum:]]+)*$' and char_length(name) between 3 and 40),
  scrambled text not null, -- the PIN
  misses integer not null default 0, -- recent wrong guesses
  misses_since timestamptz not null default now(),
  host boolean not null default false,
  photos_allowed integer not null default 100,
  added_at timestamptz not null default now()
);

-- Links that work once, for 30 days. With a shelf, the link chooses a new PIN for it instead of starting one.
create table public.two_sugars_invites (
  fingerprint text primary key,
  shelf uuid references public.two_sugars_shelves on delete cascade,
  host boolean not null default false,
  made_at timestamptz not null default now()
);

-- Devices that have typed the PIN. Only a fingerprint of each key is stored.
create table public.two_sugars_devices (
  fingerprint text primary key,
  added_at timestamptz not null default now(),
  shelf uuid not null references public.two_sugars_shelves on delete cascade
);
create index two_sugars_devices_shelf on public.two_sugars_devices (shelf);

create function public.two_sugars_hash(secret text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(secret, 'UTF8')), 'hex') $$;

-- The shelf this device is signed in to. Anyone else is stopped with "401", never shown an empty shelf.
create function public.two_sugars_shelf() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  mine uuid;
begin
  select shelf into mine from public.two_sugars_devices
  where fingerprint = public.two_sugars_hash(nullif(current_setting('request.headers', true), '')::json ->> 'x-two-sugars');
  if mine is null then raise sqlstate 'PT401' using message = 'two_sugars_locked'; end if;
  return mine;
end $$;

-- One row per book, plus one row with the id 'us' for a couple's names.
create table public.two_sugars_books (
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  data jsonb not null check (octet_length(data::text) < 500000),
  rev integer not null default 1,
  updated_at timestamptz not null default now(),
  shelf uuid not null default public.two_sugars_shelf() references public.two_sugars_shelves on delete cascade,
  primary key (shelf, id)
);

-- Photos never change once added. A new photo gets a new id.
create table public.two_sugars_photos (
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  jpeg text not null check (length(jpeg) between 1 and 4000000), -- base64
  created_at timestamptz not null default now(),
  shelf uuid not null default public.two_sugars_shelf() references public.two_sugars_shelves on delete cascade,
  primary key (shelf, id)
);

-- Earlier versions of each book, so a mistake can be undone by hand. The app can't see this table.
create table public.two_sugars_history (
  id text not null,
  rev integer not null,
  data jsonb not null,
  replaced_at timestamptz not null default now(),
  shelf uuid not null references public.two_sugars_shelves on delete cascade,
  primary key (shelf, id, rev)
);

-- People asking for an invite. Only the host can read these. They go once answered, or after 60 days.
create table public.two_sugars_requests (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  note text not null default '',
  asked_at timestamptz not null default now()
);

-- ==== Everything below is rules, not data ====

-- "Sam & Alex" and "sam-and-alex" are the same name: only letters, numbers and single dashes count.
create function public.two_sugars_tidy(name text) returns text
language sql immutable set search_path = '' as $$
  select trim(both '-' from regexp_replace(lower(normalize(replace(name, '&', ' and '))), '[^[:alnum:]]+', '-', 'g'))
$$;

-- What a device may know about its own shelf.
create function public.two_sugars_about() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'name', name, 'host', host, 'photos', photos_allowed) from public.two_sugars_shelves where id = public.two_sugars_shelf()
$$;

-- Hands out a device key. Only the functions below may call it.
create function public.two_sugars_let_in(to_shelf uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  key text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  insert into public.two_sugars_devices (fingerprint, shelf) values (public.two_sugars_hash(key), to_shelf);
  return (select jsonb_build_object('key', key, 'id', id, 'name', name, 'host', host, 'photos', photos_allowed) from public.two_sugars_shelves where id = to_shelf);
end $$;

-- Sign in. Ten wrong guesses close that shelf's door for an hour; devices already in are not affected.
-- It answers instead of raising an error, so the count is kept.
create function public.two_sugars_enter(shelf_name text, code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  door public.two_sugars_shelves;
begin
  if code is null or code !~ '^[0-9]{6}$' then return jsonb_build_object('problem', 'six_digits'); end if;
  select * into door from public.two_sugars_shelves where name = public.two_sugars_tidy(shelf_name) for update; -- one guess at a time
  if not found then return jsonb_build_object('problem', 'no_match'); end if;
  if door.misses_since < now() - interval '1 hour' then
    door.misses := 0;
    door.misses_since := now();
  end if;
  if door.misses >= 10 then return jsonb_build_object('problem', 'too_many'); end if;
  if door.scrambled <> extensions.crypt(code, door.scrambled) then
    update public.two_sugars_shelves set misses = door.misses + 1, misses_since = door.misses_since where id = door.id;
    return jsonb_build_object('problem', 'no_match');
  end if;
  update public.two_sugars_shelves set misses = 0 where id = door.id;
  return public.two_sugars_let_in(door.id);
end $$;

-- What an invite link is for, so the app can show the right page.
create function public.two_sugars_open_invite(invite text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  door public.two_sugars_invites;
begin
  select * into door from public.two_sugars_invites where fingerprint = public.two_sugars_hash(invite) and made_at > now() - interval '30 days';
  if not found then return jsonb_build_object('problem', 'no_invite'); end if;
  return jsonb_build_object('starts', door.shelf is null, 'name', (select name from public.two_sugars_shelves where id = door.shelf));
end $$;

-- Use an invite: start a shelf, or choose a new PIN for one whose PIN is forgotten.
create function public.two_sugars_join(invite text, shelf_name text, code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  door public.two_sugars_invites;
  tidy text := public.two_sugars_tidy(shelf_name);
  mine uuid;
begin
  if code is null or code !~ '^[0-9]{6}$' then return jsonb_build_object('problem', 'six_digits'); end if;
  select * into door from public.two_sugars_invites
  where fingerprint = public.two_sugars_hash(invite) and made_at > now() - interval '30 days' for update; -- two taps can't both use it
  if not found then return jsonb_build_object('problem', 'no_invite'); end if;
  if door.shelf is null then
    if tidy is null or char_length(tidy) not between 3 and 40 then return jsonb_build_object('problem', 'bad_name'); end if;
    insert into public.two_sugars_shelves (name, scrambled, host, photos_allowed)
    values (tidy, extensions.crypt(code, extensions.gen_salt('bf', 10)), door.host, case when door.host then 500 else 100 end)
    on conflict do nothing returning id into mine;
    if mine is null then return jsonb_build_object('problem', 'name_taken'); end if;
  else
    mine := door.shelf;
    update public.two_sugars_shelves set scrambled = extensions.crypt(code, extensions.gen_salt('bf', 10)), misses = 0 where id = mine;
    delete from public.two_sugars_devices where shelf = mine;
  end if;
  delete from public.two_sugars_invites where fingerprint = door.fingerprint;
  return public.two_sugars_let_in(mine);
end $$;

-- A new PIN closes the shelf on every other device until it's typed there.
create function public.two_sugars_change_pin(code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine uuid := public.two_sugars_shelf();
begin
  if code is null or code !~ '^[0-9]{6}$' then return jsonb_build_object('problem', 'six_digits'); end if;
  update public.two_sugars_shelves set scrambled = extensions.crypt(code, extensions.gen_salt('bf', 10)), misses = 0 where id = mine;
  delete from public.two_sugars_devices
  where shelf = mine and fingerprint <> public.two_sugars_hash(current_setting('request.headers', true)::json ->> 'x-two-sugars');
  return '{}'::jsonb;
end $$;

create function public.two_sugars_rename(shelf_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  mine uuid := public.two_sugars_shelf();
  tidy text := public.two_sugars_tidy(shelf_name);
begin
  if tidy is null or char_length(tidy) not between 3 and 40 then return jsonb_build_object('problem', 'bad_name'); end if;
  update public.two_sugars_shelves set name = tidy where id = mine;
  return public.two_sugars_about();
exception when unique_violation then
  return jsonb_build_object('problem', 'name_taken');
end $$;

create function public.two_sugars_leave() returns void
language sql security definer set search_path = '' as $$
  delete from public.two_sugars_devices
  where fingerprint = public.two_sugars_hash(nullif(current_setting('request.headers', true), '')::json ->> 'x-two-sugars')
$$;

-- Photos may fill this much of the project, all shelves together, so the apps next door always have room.
create function public.two_sugars_photo_space() returns bigint
language sql immutable set search_path = '' as $$ select 300 * 1024 * 1024::bigint $$;

create function public.two_sugars_host_only() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select host from public.two_sugars_shelves where id = public.two_sugars_shelf()) then
    raise sqlstate 'PT403' using message = 'two_sugars_host_only';
  end if;
end $$;

-- For the host: a link for a new couple, or for a couple who forgot their PIN.
create function public.two_sugars_invite(for_name text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  secret text := encode(extensions.gen_random_bytes(16), 'hex');
  theirs uuid;
begin
  perform public.two_sugars_host_only();
  if for_name is not null then
    select id into theirs from public.two_sugars_shelves where name = for_name;
    if theirs is null then return jsonb_build_object('problem', 'no_match'); end if;
  end if;
  insert into public.two_sugars_invites (fingerprint, shelf) values (public.two_sugars_hash(secret), theirs);
  return jsonb_build_object('invite', secret);
end $$;

-- Ask for an invite. Only the email function (supabase/functions/two-sugars) may call this, so the public key can't be
-- used to find out who has asked. One open request per address, and 20 new ones a day in all.
create function public.two_sugars_ask(who text, email text, note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  tidy_who text := trim(regexp_replace(who, '[[:space:][:cntrl:]]+', ' ', 'g'));
  tidy_email text := lower(trim(email));
  mine uuid;
begin
  if tidy_who is null or char_length(tidy_who) not between 1 and 60 then return jsonb_build_object('problem', 'bad_who'); end if;
  if tidy_email is null or char_length(tidy_email) > 200 or tidy_email !~ '^[^[:space:][:cntrl:]@<>(),;:"]+@[^[:space:][:cntrl:]@<>(),;:"]+\.[^[:space:][:cntrl:]@<>(),;:".]{2,}$' then
    return jsonb_build_object('problem', 'bad_email');
  end if;
  lock table public.two_sugars_requests in share row exclusive mode; -- so many at once can't slip past the count
  delete from public.two_sugars_requests where asked_at < now() - interval '60 days';
  if exists (select 1 from public.two_sugars_requests r where r.email = tidy_email) then return jsonb_build_object('new', false); end if;
  if (select count(*) from public.two_sugars_requests where asked_at > now() - interval '1 day') >= 20 then return jsonb_build_object('problem', 'busy_today'); end if;
  insert into public.two_sugars_requests (name, email, note) values (tidy_who, tidy_email, left(trim(coalesce(note, '')), 500));
  return jsonb_build_object('new', true, 'name', tidy_who, 'email', tidy_email);
end $$;

-- For the host: make the invite for a request. It stays on the list until the email has gone, so it can be tried again.
create function public.two_sugars_approve(request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  asked public.two_sugars_requests;
begin
  perform public.two_sugars_host_only();
  select * into asked from public.two_sugars_requests where id = request;
  if not found then return jsonb_build_object('problem', 'no_request'); end if;
  return public.two_sugars_invite() || jsonb_build_object('name', asked.name, 'email', asked.email);
end $$;

-- For the host: take a request off the list, because it was answered or declined.
create function public.two_sugars_drop_request(request uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.two_sugars_host_only();
  delete from public.two_sugars_requests where id = request;
end $$;

-- For the host: who has a shelf, who is asking for one, and how full the space for photos is. Never what's on their shelves.
create function public.two_sugars_couples() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.two_sugars_host_only();
  delete from public.two_sugars_requests where asked_at < now() - interval '60 days';
  return jsonb_build_object(
    'couples', (select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'photos', (select count(*) from public.two_sugars_photos p where p.shelf = s.id)) order by s.added_at), '[]')
                from public.two_sugars_shelves s where not s.host),
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'email', r.email, 'note', r.note) order by r.asked_at), '[]')
                 from public.two_sugars_requests r),
    'used', pg_total_relation_size('public.two_sugars_photos'),
    'space', public.two_sugars_photo_space());
end $$;

-- Each change raises the version number. The app sends the version it last saw, so
-- two devices saving at once can never silently overwrite each other.
create function public.two_sugars_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.id := old.id;
  new.shelf := old.shelf;
  new.rev := old.rev + 1;
  new.updated_at := now();
  -- Keep at most one old version per ten minutes of editing, and the latest 30 of those.
  if not exists (select 1 from public.two_sugars_history h where h.shelf = old.shelf and h.id = old.id and h.replaced_at > now() - interval '10 minutes') then
    insert into public.two_sugars_history (shelf, id, rev, data) values (old.shelf, old.id, old.rev, old.data);
    delete from public.two_sugars_history h where h.shelf = old.shelf and h.id = old.id
      and h.rev <= (select k.rev from public.two_sugars_history k where k.shelf = old.shelf and k.id = old.id order by k.rev desc offset 30 limit 1);
  end if;
  return new;
end $$;
create trigger two_sugars_changed before update on public.two_sugars_books
for each row execute function public.two_sugars_changed();

-- The app itself stops at photos_allowed. The extra half here is for photos since taken out of a visit, which stay stored.
create function public.two_sugars_room() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  full_up boolean;
begin
  if tg_table_name = 'two_sugars_books' then
    full_up := (select count(*) from public.two_sugars_books where shelf = new.shelf) >= 300;
  else
    full_up := (select count(*) from public.two_sugars_photos where shelf = new.shelf) >= (select photos_allowed * 3 / 2 from public.two_sugars_shelves where id = new.shelf)
      or pg_total_relation_size('public.two_sugars_photos') >= public.two_sugars_photo_space();
  end if;
  if full_up then
    raise sqlstate 'PT413' using message = 'two_sugars_full';
  end if;
  return new;
end $$;
create trigger two_sugars_room before insert on public.two_sugars_books for each row execute function public.two_sugars_room();
create trigger two_sugars_room before insert on public.two_sugars_photos for each row execute function public.two_sugars_room();

alter table public.two_sugars_books enable row level security;
alter table public.two_sugars_photos enable row level security;
alter table public.two_sugars_history enable row level security; -- these five have no policies: nobody gets in
alter table public.two_sugars_shelves enable row level security;
alter table public.two_sugars_invites enable row level security;
alter table public.two_sugars_devices enable row level security;
alter table public.two_sugars_requests enable row level security;

revoke all on public.two_sugars_books, public.two_sugars_photos, public.two_sugars_history, public.two_sugars_shelves, public.two_sugars_invites, public.two_sugars_devices, public.two_sugars_requests
  from public, anon, authenticated;
revoke all on function public.two_sugars_hash(text), public.two_sugars_shelf(), public.two_sugars_tidy(text), public.two_sugars_about(), public.two_sugars_let_in(uuid),
  public.two_sugars_enter(text, text), public.two_sugars_open_invite(text), public.two_sugars_join(text, text, text), public.two_sugars_change_pin(text),
  public.two_sugars_rename(text), public.two_sugars_leave(), public.two_sugars_photo_space(), public.two_sugars_host_only(), public.two_sugars_invite(text),
  public.two_sugars_couples(), public.two_sugars_ask(text, text, text), public.two_sugars_approve(uuid), public.two_sugars_drop_request(uuid),
  public.two_sugars_changed(), public.two_sugars_room() from public, anon, authenticated;

-- What the app may do: look, add and change, on its own shelf. It can never delete a book or a photo.
grant select, insert (id, data), update (data) on public.two_sugars_books to anon;
grant select, insert (id, jpeg) on public.two_sugars_photos to anon;
grant execute on function public.two_sugars_shelf(), public.two_sugars_about(), public.two_sugars_enter(text, text), public.two_sugars_open_invite(text),
  public.two_sugars_join(text, text, text), public.two_sugars_change_pin(text), public.two_sugars_rename(text), public.two_sugars_leave(),
  public.two_sugars_invite(text), public.two_sugars_couples(), public.two_sugars_approve(uuid), public.two_sugars_drop_request(uuid) to anon;
grant execute on function public.two_sugars_ask(text, text, text) to service_role;

create policy "two sugars: look" on public.two_sugars_books for select to anon using (shelf = (select public.two_sugars_shelf()));
create policy "two sugars: add" on public.two_sugars_books for insert to anon with check (shelf = (select public.two_sugars_shelf()));
create policy "two sugars: change" on public.two_sugars_books for update to anon
  using (shelf = (select public.two_sugars_shelf())) with check (shelf = (select public.two_sugars_shelf()));
create policy "two sugars: look" on public.two_sugars_photos for select to anon using (shelf = (select public.two_sugars_shelf()));
create policy "two sugars: add" on public.two_sugars_photos for insert to anon with check (shelf = (select public.two_sugars_shelf()));

commit;
