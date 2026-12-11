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
