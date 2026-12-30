-- Two Sugars' tables. They live inside an existing Supabase project next to other apps, so everything
-- here is named two_sugars_* and nothing outside that name is touched, including the project's accounts.
--
-- There is one shelf, opened with a six-digit PIN. A device that types the PIN gets its own long random
-- key, and sends it with every request in the x-two-sugars header. No key, no access.
--
-- To choose a new PIN if every device has forgotten it: delete from public.two_sugars_pin;
-- The next device to open the app picks one. No books are lost.
begin;

-- One row per book, plus one row with the id 'us' for your names.
create table public.two_sugars_books (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  data jsonb not null check (octet_length(data::text) < 500000),
  rev integer not null default 1,
  updated_at timestamptz not null default now()
);

-- Photos never change once added. A new photo gets a new id.
create table public.two_sugars_photos (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  jpeg text not null check (length(jpeg) between 1 and 4000000), -- base64
  created_at timestamptz not null default now()
);

-- Earlier versions of each book, so a mistake can be undone by hand. The app can't see this table.
create table public.two_sugars_history (
  id text not null,
  rev integer not null,
  data jsonb not null,
  replaced_at timestamptz not null default now(),
  primary key (id, rev)
);

-- The PIN, scrambled, and a count of recent wrong guesses. Never more than one row.
create table public.two_sugars_pin (
  only_one boolean primary key default true check (only_one),
  scrambled text not null,
  misses integer not null default 0,
  misses_since timestamptz not null default now()
);

-- Devices that have typed the PIN. Only a fingerprint of each key is stored.
create table public.two_sugars_devices (
  fingerprint text primary key,
  added_at timestamptz not null default now()
);

create function public.two_sugars_fingerprint() returns text
language sql stable set search_path = '' as $$
  select encode(sha256(convert_to(nullif(current_setting('request.headers', true), '')::json ->> 'x-two-sugars', 'UTF8')), 'hex')
$$;

-- True for a device with a key. Anyone else is stopped with "401", never shown an empty shelf.
create function public.two_sugars_open() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  if exists (select 1 from public.two_sugars_devices where fingerprint = public.two_sugars_fingerprint()) then
    return true;
  end if;
  raise sqlstate 'PT401' using message = 'two_sugars_locked';
end $$;

-- Has anyone chosen a PIN yet?
create function public.two_sugars_started() returns boolean
language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.two_sugars_pin) $$;

-- Type the PIN, or choose it if there isn't one yet. Ten wrong guesses close the door for an hour;
-- devices already in are not affected. It answers instead of raising an error, so the count is kept.
create function public.two_sugars_enter(code text, choosing boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  door public.two_sugars_pin;
  key text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  if code is null or code !~ '^[0-9]{6}$' then return jsonb_build_object('problem', 'six_digits'); end if;
  if choosing then
    insert into public.two_sugars_pin (scrambled) values (extensions.crypt(code, extensions.gen_salt('bf', 10)))
    on conflict do nothing;
    if not found then return jsonb_build_object('problem', 'already_chosen'); end if;
  else
    select * into door from public.two_sugars_pin for update; -- one guess at a time
    if not found then return jsonb_build_object('problem', 'not_chosen'); end if;
    if door.misses_since < now() - interval '1 hour' then
      door.misses := 0;
      door.misses_since := now();
    end if;
    if door.misses >= 10 then return jsonb_build_object('problem', 'too_many'); end if;
    if door.scrambled <> extensions.crypt(code, door.scrambled) then
      update public.two_sugars_pin set misses = door.misses + 1, misses_since = door.misses_since where only_one;
      return jsonb_build_object('problem', 'wrong_pin');
    end if;
    update public.two_sugars_pin set misses = 0 where only_one;
  end if;
  insert into public.two_sugars_devices (fingerprint) values (encode(sha256(convert_to(key, 'UTF8')), 'hex'));
  return jsonb_build_object('key', key);
end $$;

-- A new PIN closes the shelf on every other device until it's typed there.
create function public.two_sugars_change_pin(code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.two_sugars_open();
  if code is null or code !~ '^[0-9]{6}$' then return jsonb_build_object('problem', 'six_digits'); end if;
  update public.two_sugars_pin set scrambled = extensions.crypt(code, extensions.gen_salt('bf', 10)), misses = 0 where only_one;
  delete from public.two_sugars_devices where fingerprint <> public.two_sugars_fingerprint();
  return '{}'::jsonb;
end $$;

create function public.two_sugars_leave() returns void
language sql security definer set search_path = '' as $$
  delete from public.two_sugars_devices where fingerprint = public.two_sugars_fingerprint()
$$;

-- Each change raises the version number. The app sends the version it last saw, so
-- two devices saving at once can never silently overwrite each other.
create function public.two_sugars_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.id := old.id;
  new.rev := old.rev + 1;
  new.updated_at := now();
  -- Keep at most one old version per ten minutes of editing.
  if not exists (select 1 from public.two_sugars_history h where h.id = old.id and h.replaced_at > now() - interval '10 minutes') then
    insert into public.two_sugars_history (id, rev, data) values (old.id, old.rev, old.data);
  end if;
  return new;
end $$;
create trigger two_sugars_changed before update on public.two_sugars_books
for each row execute function public.two_sugars_changed();

alter table public.two_sugars_books enable row level security;
alter table public.two_sugars_photos enable row level security;
alter table public.two_sugars_history enable row level security; -- these three have no policies: nobody gets in
alter table public.two_sugars_pin enable row level security;
alter table public.two_sugars_devices enable row level security;

revoke all on public.two_sugars_books, public.two_sugars_photos, public.two_sugars_history, public.two_sugars_pin, public.two_sugars_devices
  from public, anon, authenticated;
revoke all on function public.two_sugars_fingerprint(), public.two_sugars_open(), public.two_sugars_started(), public.two_sugars_enter(text, boolean),
  public.two_sugars_change_pin(text), public.two_sugars_leave(), public.two_sugars_changed() from public, anon, authenticated;

-- What the app may do: look, add and change. It can never delete a book or a photo.
grant select, insert (id, data), update (data) on public.two_sugars_books to anon;
grant select, insert (id, jpeg) on public.two_sugars_photos to anon;
grant execute on function public.two_sugars_open(), public.two_sugars_started(), public.two_sugars_enter(text, boolean),
  public.two_sugars_change_pin(text), public.two_sugars_leave() to anon;

create policy "two sugars: look" on public.two_sugars_books for select to anon using ((select public.two_sugars_open()));
create policy "two sugars: add" on public.two_sugars_books for insert to anon with check ((select public.two_sugars_open()));
create policy "two sugars: change" on public.two_sugars_books for update to anon using ((select public.two_sugars_open())) with check ((select public.two_sugars_open()));
create policy "two sugars: look" on public.two_sugars_photos for select to anon using ((select public.two_sugars_open()));
create policy "two sugars: add" on public.two_sugars_photos for insert to anon with check ((select public.two_sugars_open()));

commit;
