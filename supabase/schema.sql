-- Run in Supabase SQL editor or psql. Credentials must not be placed here.
create table if not exists public.movo_venues (
  id text primary key,
  name text not null,
  graph jsonb not null check (graph->>'schemaVersion' = '1'),
  published boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.movo_venues enable row level security;
drop policy if exists "Read published navigation graphs" on public.movo_venues;
create policy "Read published navigation graphs" on public.movo_venues for select using (published = true);
do $$ begin
  if exists(select 1 from pg_roles where rolname='anon') then
    grant select on public.movo_venues to anon;
  end if;
  if exists(select 1 from pg_roles where rolname='authenticated') then
    grant select on public.movo_venues to authenticated;
  end if;
end $$;
-- Browser clients have no insert/update/delete policy.
