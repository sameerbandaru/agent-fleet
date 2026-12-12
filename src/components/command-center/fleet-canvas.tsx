"use client";

import { LiveArtifactRenderer } from "@openuidev/react-ui/cloud";
import type { DashboardArtifactRef } from "@/components/agent-chat";
import { library } from "@/lib/library";

export function FleetCanvas({
  artifact,
  refreshKey,
  onBuild,
  building,
}: {
  artifact: DashboardArtifactRef | null;
  refreshKey: number;
  onBuild?: () => void;
  building?: boolean;
}) {
  if (!artifact?.id && !artifact?.response) {
    return (
      <div className="fleet-empty">
        <h2>Build your first board</h2>
        <p>Your Morning Brief is a live OpenUI dashboard built from your fleet data.</p>
        {onBuild ? (
          <button type="button" onClick={onBuild} disabled={building}>
            {building ? "Building your board…" : "Build Morning Brief"}
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <div className="fleet-canvas">
      <LiveArtifactRenderer
        key={`${artifact.id ?? "response"}:${refreshKey}`}
        {...(artifact.id ? { id: artifact.id } : { response: artifact.response })}
        library={library}
        interpreter={{ url: "/api/interpreter" }}
        preview={false}
        enableProvenance
        pollInterval={30000}
      />
    </div>
  );
}