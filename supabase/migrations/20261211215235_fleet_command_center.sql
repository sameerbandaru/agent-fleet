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