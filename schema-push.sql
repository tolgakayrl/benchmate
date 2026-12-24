-- Phone alerts for timers. Run once in Supabase: SQL Editor > New query.
-- Before running: replace PASTE_YOUR_SECRET_HERE (one place, bottom) with your own long random text,
-- and use the same text as the CRON_SECRET secret of the Edge Function.

create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.push_timers (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null,
  fire_at timestamptz not null,
  title text not null,
  body text not null default '',
  primary key (user_id, key)
);
create index if not exists push_timers_fire_at on public.push_timers (fire_at);

grant select, insert, update, delete on public.push_subs, public.push_timers to authenticated;
grant all on public.push_subs, public.push_timers to service_role;
alter table public.push_subs enable row level security;
alter table public.push_timers enable row level security;
create policy "own subs" on public.push_subs for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own timers" on public.push_timers for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- The app sends the full list of timers that are still running; this makes the table match it (adds, moves and removes in one step).
-- Rows that are already due are left alone, so the notification for a timer that just ended is still sent.
create or replace function public.sync_push_timers(items jsonb) returns void
language sql security invoker as $$
  delete from public.push_timers
   where user_id = auth.uid() and fire_at > now() and key not in (select e->>'key' from jsonb_array_elements(items) e);
  insert into public.push_timers (user_id, key, fire_at, title, body)
  select auth.uid(), e->>'key', (e->>'fire_at')::timestamptz, e->>'title', coalesce(e->>'body','')
    from jsonb_array_elements(items) e
  on conflict (user_id, key) do update set fire_at = excluded.fire_at, title = excluded.title, body = excluded.body;
$$;
grant execute on function public.sync_push_timers(jsonb) to authenticated;

-- Every 10 seconds: if a timer is due, wake the Edge Function that sends the notification.
create extension if not exists pg_net;
create extension if not exists pg_cron;
create or replace function public.push_kick() returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.push_timers where fire_at <= now()) then
    perform net.http_post(
      url := 'https://lxiuftkcgopjszpswpwo.supabase.co/functions/v1/send-timer-push',
      headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','PASTE_YOUR_SECRET_HERE'),
      body := '{}'::jsonb);
  end if;
end $$;
revoke all on function public.push_kick() from public, anon, authenticated;
select cron.schedule('push-kick', '10 seconds', 'select public.push_kick()');
