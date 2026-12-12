import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getFleetSettings, supabaseConfig, type FleetSettings } from "./fleet-data";

export type ActionResult = { ok: true } | { ok: false; error: string };

function client() {
  const cfg = supabaseConfig();
  if (!cfg) return null;
  return {
    cfg,
    supabase: createClient(cfg.url, cfg.serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
  };
}

async function upsertTriage(
  sessionId: string,
  patch: Record<string, unknown>,
): Promise<ActionResult> {
  const c = client();
  if (!c) return { ok: false, error: "Demo mode: changes are disabled." };
  const now = new Date().toISOString();
  const { error } = await c.supabase.from("fleet_triage").upsert(
    { user_id: c.cfg.userId, session_id: sessionId, ...patch, updated_at: now },
    { onConflict: "user_id,session_id" },
  );
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function markReviewed(sessionId: string): Promise<ActionResult> {
  return upsertTriage(sessionId, { reviewed_at: new Date().toISOString() });
}

export async function snoozeSession(
  sessionId: string,
  minutes: number,
): Promise<ActionResult> {
  return upsertTriage(sessionId, {
    snoozed_until: new Date(Date.now() + minutes * 60_000).toISOString(),
  });
}

export async function pinSession(
  sessionId: string,
  pinned: boolean,
): Promise<ActionResult> {
  return upsertTriage(sessionId, { pinned });
}

export async function saveTriageNote(
  sessionId: string,
  note: string,
): Promise<ActionResult> {
  return upsertTriage(sessionId, { note });
}

export async function updateFleetSettings(
  patch: Partial<FleetSettings>,
): Promise<ActionResult> {
  const c = client();
  if (!c) return { ok: false, error: "Demo mode: changes are disabled." };
  const row: Record<string, unknown> = {
    user_id: c.cfg.userId,
    updated_at: new Date().toISOString(),
  };
  if (patch.dailyTokenBudget !== undefined) row.daily_token_budget = patch.dailyTokenBudget;
  if (patch.sessionTokenThreshold !== undefined) {
    row.session_token_threshold = patch.sessionTokenThreshold;
  }
  if (patch.quietMinutes !== undefined) row.quiet_minutes = patch.quietMinutes;
  if (patch.defaultDashboardId !== undefined) {
    row.default_dashboard_id = patch.defaultDashboardId;
  }
  if (patch.lastVisitAt !== undefined) row.last_visit_at = patch.lastVisitAt;
  if (patch.previousVisitAt !== undefined) row.previous_visit_at = patch.previousVisitAt;
  const { error } = await c.supabase
    .from("fleet_settings")
    .upsert(row, { onConflict: "user_id" });
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function recordVisit(): Promise<ActionResult> {
  const current = await getFleetSettings();
  if (
    current.lastVisitAt &&
    Date.now() - Date.parse(current.lastVisitAt) < 30 * 60_000
  ) {
    return { ok: true };
  }
  return updateFleetSettings({
    previousVisitAt: current.lastVisitAt,
    lastVisitAt: new Date().toISOString(),
  });
}

export async function saveDefaultDashboardId(id: string): Promise<ActionResult> {
  return updateFleetSettings({ defaultDashboardId: id });
}