import { CommandCenter } from "@/components/command-center/command-center";
import { getFleetData, getFleetSettings } from "@/lib/fleet-data";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [fleet, settings] = await Promise.all([getFleetData(), getFleetSettings()]);
  return (
    <CommandCenter
      initialDashboardId={settings.defaultDashboardId}
      initialSettings={settings}
      mode={fleet.mode}
    />
  );
}