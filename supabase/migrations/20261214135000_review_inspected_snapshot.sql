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
