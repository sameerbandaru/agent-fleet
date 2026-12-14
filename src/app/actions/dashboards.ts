"use server";

import { revalidatePath } from "next/cache";
import { createMorningBrief } from "@/lib/dashboard-service";
import { isDemoMode } from "@/lib/env";
import { assertSameOrigin } from "@/lib/server-guard";
import { dashboards, dashboardContext } from "@/lib/dashboards";
import { MORNING_BRIEF_TITLE } from "@/lib/morning-brief";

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
  const title = question.trim().slice(0, 70);
  try {
    const response = await dashboards.create(
      { title: title.toLowerCase() === MORNING_BRIEF_TITLE.toLowerCase() ? "Custom Morning Brief" : title, prompt: question },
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

export async function createMorningBriefAction(mode: "create" | "rebuild" = "create") {
  await assertSameOrigin();
  if (isDemoMode()) {
    return { ok: false as const, error: "Live boards are disabled in demo mode." };
  }
  if (mode !== "create" && mode !== "rebuild") {
    return { ok: false as const, error: "Choose Create or Rebuild." };
  }
  try {
    const { id } = await createMorningBrief(mode);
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
