import "server-only";

import { createOrEditMorningBrief } from "./morning-brief";
import { saveDefaultDashboardId } from "./triage-store";

export async function createMorningBrief(): Promise<{ id: string; response: string }> {
  const result = await createOrEditMorningBrief();
  await saveDefaultDashboardId(result.id);
  return result;
}