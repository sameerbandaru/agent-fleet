-- Agent Fleet Cockpit schema (already applied to the project via SQL Editor).
-- Personal-deployment model: one Supabase project per user, row-level
-- security scoping every row to its owner. The collector writes with the
-- service-role key from the user's own machine; the web app reads with the
-- anon key + the signed-in user's JWT (chat tools use the service role
-- server-side, scoped by FLEET_USER_ID).

create extension if not exists "pgcrypto";

create table public.fleet_agents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  machine_name text,
  collector_version text,
  last_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.agent_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  agent_id uuid references public.fleet_agents(id) on delete set null,
  provider text not null,
  provider_session_id text not null,
  model text,
  title text,
  cwd text,
  status text not null default 'ended',
  tokens_in bigint not null default 0,
  tokens_out bigint not null default 0,
  cache_tokens bigint not null default 0,
  tool_calls integer not null default 0,
  message_count integer not null default 0,
  started_at timestamptz,
  last_activity_at timestamptz,
  ended_at timestamptz,
  source_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, provider, provider_session_id)
);

create table public.usage_buckets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  bucket_start timestamptz not null,
  provider text not null,
  model text,
  tokens_in bigint not null default 0,
  tokens_out bigint not null default 0,
  unique (user_id, bucket_start, provider, model)
);

alter table public.fleet_agents enable row level security;
alter table public.agent_sessions enable row level security;
alter table public.usage_buckets enable row level security;

create policy "own agents" on public.fleet_agents
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own sessions" on public.agent_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own buckets" on public.usage_buckets
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create index agent_sessions_user_started_idx
  on public.agent_sessions (user_id, started_at desc);

-- Command Center triage state (per-user review/snooze/pin) and settings.
create table if not exists public.fleet_triage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.agent_sessions(id) on delete cascade,
  reviewed_at timestamptz,
  snoozed_until timestamptz,
  pinned boolean not null default false,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, session_id)
);

alter table public.fleet_triage enable row level security;
drop policy if exists "own triage" on public.fleet_triage;
create policy "own triage" on public.fleet_triage
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists fleet_triage_user_state_idx
  on public.fleet_triage (user_id, reviewed_at, snoozed_until);

create table if not exists public.fleet_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  daily_token_budget bigint,
  session_token_threshold bigint not null default 1000000,
  quiet_minutes int not null default 10,
  default_dashboard_id text,
  last_visit_at timestamptz,
  previous_visit_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.fleet_settings enable row level security;
drop policy if exists "own settings" on public.fleet_settings;
create policy "own settings" on public.fleet_settings
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create index if not exists agent_sessions_user_activity_idx
  on public.agent_sessions (user_id, last_activity_at desc);

-- Review precisely the snapshot the operator inspected. The lock also serializes collector updates.
alter table public.fleet_triage add column if not exists reviewed_evidence jsonb;

create or replace function public.review_fleet_session(
  p_user_id uuid,
  p_session_id uuid,
  p_evidence jsonb,
  p_note text default null
) returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  s public.agent_sessions%rowtype;
begin
  select a.* into s
    from public.agent_sessions a
    where a.user_id = p_user_id and a.id = p_session_id
    for update;

  if not found or s.last_activity_at is distinct from (p_evidence->>'lastActivityAt')::timestamptz
    or (p_evidence - 'lastActivityAt') is distinct from jsonb_build_object(
      'tokensIn', s.tokens_in, 'tokensOut', s.tokens_out,
      'model', s.model, 'title', coalesce(s.title, s.provider || ' session'),
      'toolCalls', s.tool_calls
    ) then
    return false;
  end if;

  insert into public.fleet_triage as t (user_id, session_id, reviewed_at, reviewed_evidence, note, updated_at)
    values (p_user_id, p_session_id, now(), p_evidence, p_note, now())
    on conflict (user_id, session_id) do update set
      reviewed_at = excluded.reviewed_at,
      reviewed_evidence = excluded.reviewed_evidence,
      note = coalesce(excluded.note, t.note),
      updated_at = excluded.updated_at;
  return true;
end;
$$;

revoke execute on function public.review_fleet_session(uuid, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.review_fleet_session(uuid, uuid, jsonb, text) to service_role;
