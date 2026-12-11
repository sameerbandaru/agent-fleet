import "server-only";

import { dashboardContext, dashboards } from "./dashboards";
import { MORNING_BRIEF_PROMPT } from "./dashboard-prompts";
import { openui, userId } from "./openui";
import { saveDefaultDashboardId } from "./triage-store";

export async function createMorningBrief(): Promise<{ id: string; response: string }> {
  const response = await dashboards.create(
    { title: "Morning Brief", prompt: MORNING_BRIEF_PROMPT },
    dashboardContext,
    { signal: AbortSignal.timeout(300_000) },
  );
  const list = await openui.artifacts.list({
    userId,
    kind: "dashboard",
    name: "Morning Brief",
    limit: 10,
  });
  const artifact = list.data.find((item) => item.name === "Morning Brief") ?? list.data[0];
  if (!artifact) throw new Error("Dashboard was created but could not be found.");
  await saveDefaultDashboardId(artifact.id);
  return { id: artifact.id, response };
}