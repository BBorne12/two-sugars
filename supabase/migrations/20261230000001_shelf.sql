-- Two Sugars: everything a couple's shelf needs, locked to their own account.
-- The app can add and change things here, but it has no permission to delete anything.

-- One row per book, plus one row with the id 'us' for your names.
create table public.items (
  owner uuid not null default auth.uid() references auth.users (id) on delete restrict,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  data jsonb not null check (octet_length(data::text) < 500000),
  rev integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (owner, id)
);

-- Photos never change once added. A new photo gets a new id.
create table public.photos (
  owner uuid not null default auth.uid() references auth.users (id) on delete restrict,
  id text not null check (id ~ '^[A-Za-z0-9_-]{1,40}$'),
  jpeg text not null check (length(jpeg) between 1 and 4000000), -- base64
  created_at timestamptz not null default now(),
  primary key (owner, id)
);

-- Earlier versions of each row, so a mistake can be undone by hand. The app can't see this table.
create table public.item_history (
  owner uuid not null,
  id text not null,
  rev integer not null,
  data jsonb not null,
  replaced_at timestamptz not null default now(),
  primary key (owner, id, rev)
);

-- Each change raises the version number. The app sends the version it last saw, so
-- two devices saving at once can never silently overwrite each other.
create function public.item_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.owner := old.owner;
  new.id := old.id;
  new.rev := old.rev + 1;
  new.updated_at := now();
  -- Keep at most one old version per ten minutes of editing.
  if not exists (
    select 1 from public.item_history h
    where h.owner = old.owner and h.id = old.id and h.replaced_at > now() - interval '10 minutes'
  ) then
    insert into public.item_history (owner, id, rev, data) values (old.owner, old.id, old.rev, old.data);
  end if;
  return new;
end $$;
revoke all on function public.item_changed() from public, anon, authenticated;

create trigger item_changed before update on public.items
for each row execute function public.item_changed();

alter table public.items enable row level security;
alter table public.photos enable row level security;
alter table public.item_history enable row level security; -- no policies: nobody gets in

revoke all on public.items, public.photos, public.item_history from public, anon, authenticated;
grant select on public.items, public.photos to authenticated;
grant insert (id, data) on public.items to authenticated;
grant update (data) on public.items to authenticated;
grant insert (id, jpeg) on public.photos to authenticated;

create policy "see your own items" on public.items for select to authenticated using (owner = (select auth.uid()));
create policy "add your own items" on public.items for insert to authenticated with check (owner = (select auth.uid()));
create policy "change your own items" on public.items for update to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "see your own photos" on public.photos for select to authenticated using (owner = (select auth.uid()));
create policy "add your own photos" on public.photos for insert to authenticated with check (owner = (select auth.uid()));

-- A harmless question the daily check-in asks, so a free database isn't paused for being quiet.
create function public.awake() returns boolean
language sql stable security invoker set search_path = '' as $$ select true $$;
revoke all on function public.awake() from public;
grant execute on function public.awake() to anon, authenticated;
