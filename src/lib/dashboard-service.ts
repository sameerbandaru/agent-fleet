import "server-only";

import { createOrEditMorningBrief } from "./morning-brief";

export async function createMorningBrief(mode: "create" | "rebuild" = "create"): Promise<{ id: string; response: string }> {
  return createOrEditMorningBrief(mode);
}