-- Run once in Supabase: SQL Editor > New query
create table if not exists public.docs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  path text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, path)
);
-- New Supabase projects do not expose new tables automatically
grant select, insert, update, delete on public.docs to authenticated;
alter table public.docs enable row level security;
create policy "own rows" on public.docs for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
alter publication supabase_realtime add table public.docs;
