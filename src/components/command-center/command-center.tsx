"use client";

import { useCallback, useEffect, useState } from "react";
import { OpenUICloudProvider, useArtifactList } from "@openuidev/react-ui/cloud";
import AgentChat, { type DashboardArtifactRef } from "@/components/agent-chat";
import { createMorningBriefAction } from "@/app/actions/dashboards";
import { recordVisitAction } from "@/app/actions/triage";
import { FleetActionProvider } from "./fleet-action-provider";
import { FleetCanvas } from "./fleet-canvas";
import { SessionDetailDrawer } from "./session-detail-drawer";
import { ViewsRail } from "./views-rail";

export function CommandCenter({
  initialDashboardId,
  mode,
}: {
  initialDashboardId: string | null;
  mode: "live" | "demo";
}) {
  return (
    <OpenUICloudProvider token="/api/frontend-token">
      <CommandCenterInner initialDashboardId={initialDashboardId} mode={mode} />
    </OpenUICloudProvider>
  );
}

function CommandCenterInner({
  initialDashboardId,
  mode,
}: {
  initialDashboardId: string | null;
  mode: "live" | "demo";
}) {
  const [active, setActive] = useState<DashboardArtifactRef | null>(
    initialDashboardId ? { id: initialDashboardId } : null,
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [filter, setFilter] = useState<{ provider?: string; search?: string }>({});
  const [detailId, setDetailId] = useState<string | null>(null);
  const [building, setBuilding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const artifacts = useArtifactList({ filter: { type: "dashboard" } });

  useEffect(() => {
    if (!active && artifacts.artifacts.length > 0) {
      setActive({ id: artifacts.artifacts[0].id });
    }
  }, [active, artifacts.artifacts]);

  useEffect(() => {
    if (mode === "live") void recordVisitAction().catch(() => undefined);
  }, [mode]);

  const openDashboard = useCallback((ref: DashboardArtifactRef) => {
    setActive(ref);
    setRefreshKey((k) => k + 1);
  }, []);

  const build = useCallback(async () => {
    setBuilding(true);
    setNotice(null);
    const result = await createMorningBriefAction();
    setBuilding(false);
    if (result.ok) {
      setActive({ id: result.id });
      setRefreshKey((k) => k + 1);
      artifacts.refresh();
    } else {
      setNotice(result.error);
    }
  }, [artifacts]);

  const ask = useCallback((prompt: string) => {
    setPendingPrompt(prompt);
    setDetailId(null);
  }, []);
  const showInBoard = useCallback(
    (next: { provider?: string; search?: string }) => setFilter(next),
    [],
  );
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  return (
    <div className="command-center">
      <ViewsRail
        activeId={active?.id}
        mode={mode}
        building={building}
        onSelect={(id) => setActive({ id })}
        onBuild={() => void build()}
      />
      <main className="fleet-main">
        <header className="fleet-topbar">
          <div>
            <div className="fleet-eyebrow">Agent Fleet Cockpit</div>
            <h1>What needs you today?</h1>
          </div>
          <div className="fleet-top-actions">
            <span className={`fleet-badge ${mode}`}>{mode === "live" ? "Live" : "Demo"}</span>
            <button type="button" onClick={refresh}>
              Refresh
            </button>
            <a href="/chat">Open chat</a>
          </div>
        </header>
        {notice ? <div className="fleet-notice">{notice}</div> : null}
        <FleetActionProvider
          mode={mode}
          filter={filter}
          onAsk={ask}
          onShowInBoard={showInBoard}
          onRefresh={refresh}
          onOpenSession={setDetailId}
          onError={setNotice}
        >
          <FleetCanvas
            artifact={active}
            refreshKey={refreshKey}
            onBuild={() => void build()}
            building={building}
          />
          <SessionDetailDrawer
            sessionId={detailId}
            mode={mode}
            onClose={() => setDetailId(null)}
            onChanged={refresh}
            onAsk={ask}
          />
        </FleetActionProvider>
      </main>
      <aside className="fleet-chat-pane">
        <AgentChat
          variant="panel"
          onOpenDashboard={openDashboard}
          pendingPrompt={pendingPrompt}
          onPendingPromptConsumed={() => setPendingPrompt(null)}
        />
      </aside>
    </div>
  );
}