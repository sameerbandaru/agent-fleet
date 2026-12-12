import { dashboardContext, dashboards } from "./dashboards";
import { MORNING_BRIEF_PROMPT } from "./dashboard-prompts";
import { openui, userId } from "./openui";

/**
 * Idempotent Morning Brief seed: edit the existing artifact if it exists,
 * otherwise create one. This keeps the saved board fresh when the prompt or
 * component library changes.
 */
export async function createOrEditMorningBrief(): Promise<{ id: string; response: string }> {
  const existing = await openui.artifacts.list({
    userId,
    kind: "dashboard",
    name: "Morning Brief",
    limit: 10,
  });
  const current = existing.data.find((artifact) => artifact.name === "Morning Brief");

  if (current) {
    const response = await dashboards.edit(
      { id: current.id, prompt: MORNING_BRIEF_PROMPT },
      dashboardContext,
      { signal: AbortSignal.timeout(300_000) },
    );
    return { id: current.id, response };
  }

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
  return { id: artifact.id, response };
}