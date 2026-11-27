-- =====================================================================
--  Team Map — Supabase schema
--  Paste the whole file into the Supabase SQL editor and press Run.
--  Safe to run more than once.
-- =====================================================================

-- ---------- table ----------
create table if not exists public.members (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  name        text not null,
  role        text not null,
  description text,
  fun_fact    text,
  ask_about   text,
  client_name text,
  point_a     text,
  point_b     text,
  region      text not null,
  lat         double precision not null,
  lng         double precision not null,
  color       text,
  photo_url   text
);

alter table public.members enable row level security;

-- ---------- access ----------
-- The map is a plain static page: every visitor talks to Supabase with the
-- same publishable key, so these policies are what "anyone can add
-- themselves" actually means. See the "Locking it down" section in
-- setup-supabase.md if you want a read-only public map.
drop policy if exists "members readable by anyone"  on public.members;
drop policy if exists "anyone can add a member"     on public.members;
drop policy if exists "anyone can edit a member"    on public.members;
drop policy if exists "anyone can delete a member"  on public.members;

create policy "members readable by anyone" on public.members
  for select to anon, authenticated using (true);

create policy "anyone can add a member" on public.members
  for insert to anon, authenticated with check (true);

create policy "anyone can edit a member" on public.members
  for update to anon, authenticated using (true) with check (true);

create policy "anyone can delete a member" on public.members
  for delete to anon, authenticated using (true);

-- ---------- realtime ----------
-- Lets open tabs update the moment somebody adds a pin.
do $$
begin
  alter publication supabase_realtime add table public.members;
exception
  when duplicate_object then null;
end $$;

-- ---------- photo storage ----------
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do nothing;

drop policy if exists "photos are publicly readable" on storage.objects;
drop policy if exists "anyone can upload a photo"    on storage.objects;

create policy "photos are publicly readable" on storage.objects
  for select to anon, authenticated using (bucket_id = 'photos');

create policy "anyone can upload a photo" on storage.objects
  for insert to anon, authenticated with check (bucket_id = 'photos');
