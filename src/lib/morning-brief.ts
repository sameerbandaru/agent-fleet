import { dashboardContext, dashboards } from "./dashboards";
import { MORNING_BRIEF_PROMPT } from "./dashboard-prompts";
import { openui, userId } from "./openui";

/**
 * Idempotent Morning Brief seed: edit the existing artifact if it exists,
 * otherwise create one. This keeps the saved board fresh when the prompt or
 * component library changes.
 */
export const MORNING_BRIEF_TITLE = "Morning Brief";

export async function createOrEditMorningBrief(mode: "create" | "rebuild" = "rebuild"): Promise<{ id: string; response: string }> {
  const existing = await openui.artifacts.list({
    userId,
    kind: "dashboard",
    name: MORNING_BRIEF_TITLE,
    limit: 10,
  });
  const current = existing.data.find((artifact) => artifact.name === MORNING_BRIEF_TITLE);

  if (current && mode === "create") return { id: current.id, response: "" };

  if (current) {
    const response = await dashboards.edit(
      { id: current.id, prompt: MORNING_BRIEF_PROMPT },
      dashboardContext,
      { signal: AbortSignal.timeout(300_000) },
    );
    return { id: current.id, response };
  }

  const response = await dashboards.create(
    { title: MORNING_BRIEF_TITLE, prompt: MORNING_BRIEF_PROMPT },
    dashboardContext,
    { signal: AbortSignal.timeout(300_000) },
  );
  const list = await openui.artifacts.list({
    userId,
    kind: "dashboard",
    name: MORNING_BRIEF_TITLE,
    limit: 10,
  });
  const artifact = list.data.find((item) => item.name === MORNING_BRIEF_TITLE);
  if (!artifact) throw new Error("Dashboard was created but could not be found.");
  return { id: artifact.id, response };
}