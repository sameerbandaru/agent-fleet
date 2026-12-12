import "server-only";

import { createOrEditMorningBrief } from "./morning-brief";

export async function createMorningBrief(): Promise<{ id: string; response: string }> {
  return createOrEditMorningBrief();
}