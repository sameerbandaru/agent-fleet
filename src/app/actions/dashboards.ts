"use server";

import { revalidatePath } from "next/cache";
import { createMorningBrief } from "@/lib/dashboard-service";
import { assertSameOrigin } from "@/lib/server-guard";
import { dashboards, dashboardContext } from "@/lib/dashboards";

export async function generateBoardAction(question: string) {
  await assertSameOrigin();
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
