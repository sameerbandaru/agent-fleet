"use server";

import { revalidatePath } from "next/cache";
import { createMorningBrief } from "@/lib/dashboard-service";
import { assertSameOrigin } from "@/lib/server-guard";

export async function createMorningBriefAction() {
  await assertSameOrigin();
  try {
    const { id } = await createMorningBrief();
    revalidatePath("/");
    return { ok: true as const, id };
  } catch (error) {
    return {
      ok: false as const,
      error: error instanceof Error ? error.message : "Failed to create dashboard",
    };
  }
}