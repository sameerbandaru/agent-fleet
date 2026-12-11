import { createClient } from "@supabase/supabase-js";
import { dashboardContext, dashboards } from "../src/lib/dashboards";
import { MORNING_BRIEF_PROMPT } from "../src/lib/dashboard-prompts";
import { openui, userId } from "../src/lib/openui";

async function main() {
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
  if (!artifact) throw new Error("Dashboard created but not found in artifact list");

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const fleetUser = process.env.FLEET_USER_ID;
  let saved = false;
  if (url && key && fleetUser) {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await supabase.from("fleet_settings").upsert(
      {
        user_id: fleetUser,
        default_dashboard_id: artifact.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (error) throw error;
    saved = true;
  }

  console.log(JSON.stringify({ id: artifact.id, saved, response }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});