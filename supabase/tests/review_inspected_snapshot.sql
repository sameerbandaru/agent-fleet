-- Run only on a disposable database after applying the schema and migration.
begin;
do $$
declare
  owner_id uuid := gen_random_uuid();
  other_id uuid := gen_random_uuid();
  fixture_session_id uuid := gen_random_uuid();
  initial_activity timestamptz := '2026-12-12 09:00:00+00';

  saved_note text;
  saved_evidence jsonb;
  evidence jsonb := jsonb_build_object(
    'lastActivityAt', '2026-12-12T09:00:00+00:00', 'tokensIn', 0,
    'tokensOut', 0, 'model', null, 'title', 'fixture session', 'toolCalls', 0
  );
  refreshed_evidence jsonb;
begin
  insert into auth.users (id) values (owner_id), (other_id);
  insert into public.agent_sessions (id, user_id, provider, provider_session_id, last_activity_at)
    values (fixture_session_id, owner_id, 'fixture', 'review', initial_activity);

  if public.review_fleet_session(other_id, fixture_session_id, evidence, 'wrong owner') is distinct from false then
    raise exception 'Review allowed across users';
  end if;
  if public.review_fleet_session(owner_id, fixture_session_id, evidence, 'first note') is distinct from true then
    raise exception 'Valid review rejected';
  end if;
  update public.agent_sessions set tokens_in = 20 where id = fixture_session_id;
  refreshed_evidence := jsonb_set(evidence, '{tokensIn}', '20');
  if public.review_fleet_session(owner_id, fixture_session_id, evidence, 'stale note') is distinct from false then
    raise exception 'Stale review accepted';
  end if;
  select t.note, t.reviewed_evidence into saved_note, saved_evidence
    from public.fleet_triage t where t.session_id = fixture_session_id and t.user_id = owner_id;
  if saved_note is distinct from 'first note' or saved_evidence is distinct from evidence then
    raise exception 'Stale review changed note or reviewed activity';
  end if;
  if public.review_fleet_session(owner_id, fixture_session_id, refreshed_evidence) is distinct from true then
    raise exception 'Refresh did not allow review';
  end if;
  select t.note, t.reviewed_evidence into saved_note, saved_evidence
    from public.fleet_triage t where t.session_id = fixture_session_id and t.user_id = owner_id;
  if saved_note is distinct from 'first note' or saved_evidence is distinct from refreshed_evidence then
    raise exception 'Review unexpectedly cleared existing note';
  end if;
end;
$$;
rollback;
