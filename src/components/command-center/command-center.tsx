"use client";

import { useCallback, useEffect, useState } from "react";
import { OpenUICloudProvider, useArtifactList } from "@openuidev/react-ui/cloud";
import AgentChat, { type DashboardArtifactRef } from "@/components/agent-chat";
import { createMorningBriefAction } from "@/app/actions/dashboards";
import { recordVisitAction } from "@/app/actions/triage";
import type { FleetSettings } from "@/lib/fleet-data";
import { FleetActionProvider } from "./fleet-action-provider";
import { FleetCanvas } from "./fleet-canvas";
import { SessionDetailDrawer } from "./session-detail-drawer";
import { SettingsDrawer } from "./settings-drawer";
import { ViewsRail } from "./views-rail";

export function CommandCenter({
  initialDashboardId,
  initialSettings,
  mode,
}: {
  initialDashboardId: string | null;
  initialSettings: FleetSettings;
  mode: "live" | "demo";
}) {
  return (
    <OpenUICloudProvider token="/api/frontend-token">
      <CommandCenterInner
        initialDashboardId={initialDashboardId}
        initialSettings={initialSettings}
        mode={mode}
      />
    </OpenUICloudProvider>
  );
}

function CommandCenterInner({
  initialDashboardId,
  initialSettings,
  mode,
}: {
  initialDashboardId: string | null;
  initialSettings: FleetSettings;
  mode: "live" | "demo";
}) {
  const [active, setActive] = useState<DashboardArtifactRef | null>(
    initialDashboardId ? { id: initialDashboardId } : null,
  );
  const [refreshKey, setRefreshKey] = useState(0);
  const [pendingPrompt, setPendingPrompt] = useState<string | null>(null);
  const [filter, setFilter] = useState<{ provider?: string; search?: string }>({});
  const [detailId, setDetailId] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [settings, setSettings] = useState(initialSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [building, setBuilding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const artifacts = useArtifactList({ filter: { type: "dashboard" } });
  const defaultArtifact =
    artifacts.artifacts.find((artifact) => artifact.title === "Morning Brief") ??
    artifacts.artifacts[0];
  const resolvedActive: DashboardArtifactRef | null =
    active ?? (defaultArtifact ? { id: defaultArtifact.id } : null);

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
    setChatOpen(true);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = target && /INPUT|TEXTAREA|SELECT/.test(target.tagName);
      if (event.key === "/" && !typing) {
        event.preventDefault();
        setChatOpen(true);
        const composer = document.querySelector<HTMLElement>(
          ".fleet-chat-pane textarea, .fleet-chat-pane [contenteditable='true']",
        );
        composer?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const showInBoard = useCallback(
    (next: { provider?: string; search?: string }) => setFilter(next),
    [],
  );
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  return (
    <div className="command-center">
      <ViewsRail
        activeId={resolvedActive?.id}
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
            <select
              className="fleet-mobile-view-select"
              value={resolvedActive?.id ?? ""}
              onChange={(event) => setActive({ id: event.target.value })}
              aria-label="Select board"
            >
              {artifacts.artifacts.map((artifact) => (
                <option key={artifact.id} value={artifact.id}>
                  {artifact.title}
                </option>
              ))}
            </select>
            <span className={`fleet-badge ${mode}`}>
              <span className="fleet-live-dot" />
              {mode === "live" ? "Live" : "Demo"}
            </span>
            <button type="button" onClick={refresh}>
              Refresh
            </button>
            <button type="button" onClick={() => setSettingsOpen(true)}>
              Settings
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
            artifact={resolvedActive}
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
        <SettingsDrawer
          open={settingsOpen}
          settings={settings}
          mode={mode}
          onClose={() => setSettingsOpen(false)}
          onSaved={(next) => {
            setSettings(next);
            setSettingsOpen(false);
            // Query results are cached by the live renderer; a reload guarantees
            // the budget gauge and triage queue reflect the new thresholds.
            window.location.reload();
          }}
        />
      </main>
      <aside className={`fleet-chat-pane ${chatOpen ? "open" : ""}`}>
        <AgentChat
          variant="panel"
          onOpenDashboard={openDashboard}
          pendingPrompt={pendingPrompt}
          onPendingPromptConsumed={() => setPendingPrompt(null)}
        />
      </aside>
      <button
        type="button"
        className="fleet-chat-toggle"
        onClick={() => setChatOpen((open) => !open)}
      >
        {chatOpen ? "Close chat" : "Ask your fleet"}
      </button>
    </div>
  );
}