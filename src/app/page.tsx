import { CommandCenter } from "@/components/command-center/command-center";
import { getTriageContext } from "@/lib/triage";
import { demoFleetData } from "@/lib/demo-fleet";
import { isLiveConfigured } from "@/lib/fleet-data";
import { median } from "@/lib/triage-rules";
import { hasShipCheckEvidence } from "@/lib/ship-check-evidence.server";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ demo?: string }>;
}) {
  const demo = (await searchParams).demo === "1";
  let ctx: Awaited<ReturnType<typeof getTriageContext>> | null = null;
  if (!demo && isLiveConfigured()) {
    try {
      ctx = await getTriageContext();
    } catch (error) {
      console.error("[page] live fleet unavailable, using demo:", error);
    }
  }
  if (ctx?.fleet.mode === "live") {
    const {
      fleet,
      settings,
      states,
      todayTokens,
      previousDaysMedian,
      medianSessionTokens,
      todayCostUsd,
      dailyUsage,
    } = ctx;
    return (
      <CommandCenter
        key="live"
        demo={false}
        cost={todayCostUsd}
        dailyUsage={dailyUsage}
        input={{
          now: Date.parse(fleet.generatedAt),
          sessions: fleet.sessions.map((s) => ({
            ...s,
            sourcePath: null,
            providerSessionId: "",
          })),
          agents: fleet.agents,
          settings,
          states,
          todayTokens,
          previousDaysMedian,
          medianSessionTokens,
        }}
      />
    );
  }
  const { sessions, agents, generatedAt } = demoFleetData();
  // Give the walkthrough one clear outlier to investigate.
  const query = sessions.find((s) => s.id === "demo-s4");
  if (query) query.tokensIn = 278700;
  const now = Date.parse(generatedAt);
  const todayTokens = sessions.reduce(
    (sum, s) => sum + s.tokensIn + s.tokensOut,
    0,
  );
  return (
    <CommandCenter
      key="demo"
      shipCheckReplay={demo && await hasShipCheckEvidence()}
      demo
      liveUnavailable={!demo && isLiveConfigured()}
      cost={null}
      input={{
        now,
        sessions,
        agents,
        states: {},
        todayTokens,
        previousDaysMedian: 900000,
        medianSessionTokens: median(
          sessions.map((s) => s.tokensIn + s.tokensOut),
        ),
        settings: {
          dailyTokenBudget: 1000000,
          sessionTokenThreshold: 150000,
          quietMinutes: 30,
          lastVisitAt: new Date(now - 8 * 3600000).toISOString(),
          previousVisitAt: null,
        },
      }}
    />
  );
}
