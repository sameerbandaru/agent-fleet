"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod/v4";
import { assertSameOrigin } from "@/lib/server-guard";
import { reviewEvidenceSchema, type ReviewEvidence } from "@/lib/review-evidence";
import { getSessionDetail } from "@/lib/triage";
import {
  markReviewed,
  pinSession,
  recordVisit,
  saveTriageNote,
  snoozeSession,
  updateFleetSettings,
} from "@/lib/triage-store";

const idSchema = z.string().uuid();
const readIdSchema = z.string().min(1).max(128);

export async function markReviewedAction(
  sessionId: string,
  evidence: ReviewEvidence,
  note?: string,
) {
  await assertSameOrigin();
  const parsed = idSchema.safeParse(sessionId);
  if (!parsed.success) return { ok: false as const, error: "Invalid session id" };
  const snapshot = reviewEvidenceSchema.safeParse(evidence);
  const reviewNote = z.string().max(2_000).optional().safeParse(note);
  if (!snapshot.success || !reviewNote.success) {
    return { ok: false as const, error: "Invalid review" };
  }
  const result = await markReviewed(parsed.data, snapshot.data, reviewNote.data);
  if (result.ok) revalidatePath("/");
  return result;
}

export async function snoozeSessionAction(sessionId: string, minutes: number) {
  await assertSameOrigin();
  const parsed = idSchema.safeParse(sessionId);
  const mins = z.number().int().min(1).max(10_080).safeParse(minutes);
  if (!parsed.success || !mins.success) return { ok: false as const, error: "Invalid snooze" };
  const result = await snoozeSession(parsed.data, mins.data);
  if (result.ok) revalidatePath("/");
  return result;
}

export async function pinSessionAction(sessionId: string, pinned: boolean) {
  await assertSameOrigin();
  const parsed = idSchema.safeParse(sessionId);
  if (!parsed.success) return { ok: false as const, error: "Invalid session id" };
  const result = await pinSession(parsed.data, pinned);
  if (result.ok) revalidatePath("/");
  return result;
}

export async function saveTriageNoteAction(sessionId: string, note: string) {
  await assertSameOrigin();
  const parsed = idSchema.safeParse(sessionId);
  const text = z.string().max(2_000).safeParse(note);
  if (!parsed.success || !text.success) return { ok: false as const, error: "Invalid note" };
  const result = await saveTriageNote(parsed.data, text.data);
  if (result.ok) revalidatePath("/");
  return result;
}

export async function updateSettingsAction(patch: {
  dailyTokenBudget?: number | null;
  sessionTokenThreshold?: number;
  quietMinutes?: number;
}) {
  await assertSameOrigin();
  const parsed = z
    .object({
      dailyTokenBudget: z.number().int().positive().nullable().optional(),
      sessionTokenThreshold: z.number().int().positive().optional(),
      quietMinutes: z.number().int().min(1).max(120).optional(),
    })
    .safeParse(patch);
  if (!parsed.success) return { ok: false as const, error: "Invalid settings" };
  const result = await updateFleetSettings(parsed.data);
  if (result.ok) revalidatePath("/");
  return result;
}

export async function recordVisitAction() {
  await assertSameOrigin();
  return recordVisit();
}

export async function getSessionDetailAction(sessionId: string) {
  await assertSameOrigin();
  const parsed = readIdSchema.safeParse(sessionId);
  if (!parsed.success) return { ok: false as const, error: "Invalid session id" };
  const result = await getSessionDetail(parsed.data);
  if (!result.found) return { ok: false as const, error: "Session not found" };
  return { ok: true as const, mode: result.mode, session: result.session };
}
