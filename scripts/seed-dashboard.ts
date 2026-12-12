import { createClient } from "@supabase/supabase-js";
import { createOrEditMorningBrief } from "../src/lib/morning-brief";

async function main() {
  const { id, response } = await createOrEditMorningBrief();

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
        default_dashboard_id: id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (error) throw error;
    saved = true;
  }

  console.log(JSON.stringify({ id, saved, response }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});