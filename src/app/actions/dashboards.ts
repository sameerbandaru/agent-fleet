"use server";

import { revalidatePath } from "next/cache";
import { createMorningBrief } from "@/lib/dashboard-service";
import { isDemoMode } from "@/lib/env";
import { assertSameOrigin } from "@/lib/server-guard";
import { dashboards, dashboardContext } from "@/lib/dashboards";

export async function generateBoardAction(question: string) {
  await assertSameOrigin();
  if (isDemoMode()) {
    return { ok: false as const, error: "Live boards are disabled in demo mode." };
  }
  if (typeof question !== "string" || !question.trim() || question.length > 500)
    return {
      ok: false as const,
      error: "Enter a question of up to 500 characters.",
    };
  try {
    const response = await dashboards.create(
      { title: question.slice(0, 70), prompt: question },
      dashboardContext,
      { signal: AbortSignal.timeout(300_000) },
    );
    return { ok: true as const, response };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error ? error.message : "Could not generate board",
    };
  }
}

export async function createMorningBriefAction() {
  await assertSameOrigin();
  if (isDemoMode()) {
    return { ok: false as const, error: "Live boards are disabled in demo mode." };
  }
  try {
    const { id } = await createMorningBrief();
    revalidatePath("/");
    return { ok: true as const, id };
  } catch (error) {
    return {
      ok: false as const,
      error:
        error instanceof Error ? error.message : "Failed to create dashboard",
    };
  }
}
