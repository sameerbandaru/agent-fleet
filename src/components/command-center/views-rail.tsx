"use client";

import { useEffect, useRef, useState } from "react";

import {
  useArtifactDelete,
  useArtifactList,
  useArtifactPin,
  useArtifactUnpin,
  useArtifactUpdate,
} from "@openuidev/react-ui/cloud";

interface ViewsRailProps {
  activeId?: string;
  building: boolean;
  onSelect: (id: string) => void;
  onBuild: () => void;
  onRebuild?: () => void;
}

export function ViewsRail({ activeId, building, onSelect, onBuild, onRebuild }: ViewsRailProps) {
  const { artifacts, isLoading, error, refresh, hasMore, loadMore } = useArtifactList({
    filter: { type: "dashboard" },
  });
  const briefList = useArtifactList({
    filter: { type: "dashboard", search: "Morning Brief", isOwner: true },
  });
  const brief = briefList.artifacts.find((artifact) => artifact.title === "Morning Brief");
  const [renameError, setRenameError] = useState("");
  const wasBuilding = useRef(building);
  const refreshBrief = briefList.refresh;
  useEffect(() => {
    if (wasBuilding.current && !building) {
      refresh();
      refreshBrief();
    }
    wasBuilding.current = building;
  }, [building, refresh, refreshBrief]);
  const pin = useArtifactPin();
  const unpin = useArtifactUnpin();
  const remove = useArtifactDelete();
  const update = useArtifactUpdate();

  return (
    <section>

      <button
        type="button"
        className="fleet-build-button"
        onClick={() => (brief ? onSelect(brief.id) : onBuild())}
        disabled={building || (!brief && (briefList.isLoading || !!briefList.error))}
      >
        {building ? "Building…" : "Open Morning Brief"}
      </button>

      {briefList.error && !brief ? (
        <button type="button" onClick={refreshBrief}>Retry loading Morning Brief</button>
      ) : null}
      {brief && onRebuild ? (
        <button type="button" disabled={building} onClick={() => {
          if (window.confirm("Rebuild the saved Morning Brief layout?")) onRebuild();
        }}>Rebuild Morning Brief</button>
      ) : null}

      <div className="fleet-rail-label">Views</div>
      {renameError ? <p role="alert">{renameError}</p> : null}
      {isLoading ? <div className="fleet-rail-muted">Loading views…</div> : null}
      {error ? (
        <div className="fleet-rail-error">
          {error.message}
          <button type="button" onClick={() => refresh()}>
            Retry
          </button>
        </div>
      ) : null}
      {!isLoading && artifacts.length === 0 ? (
        <div className="fleet-rail-muted">No saved boards yet.</div>
      ) : null}
      <div className="fleet-rail-list">
        {artifacts.map((artifact) => (
          <div
            key={artifact.id}
            className={`fleet-rail-item ${artifact.id === activeId ? "active" : ""}`}
          >
            <button
              type="button"
              className="fleet-rail-item-main"
              onClick={() => onSelect(artifact.id)}
            >
              <span className="fleet-rail-item-title">{artifact.title}</span>
              <span className="fleet-rail-item-meta">
                {artifact.pinned ? "Pinned · " : ""}
                {artifact.updatedAt
                  ? new Date(artifact.updatedAt).toLocaleDateString()
                  : ""}
              </span>
            </button>
            <div className="fleet-rail-item-actions">
              {artifact.pinned ? (
                <button
                  type="button"
                  title="Unpin"
                  onClick={() => void unpin.unpin(artifact.id)}
                >
                  −
                </button>
              ) : (
                <button type="button" title="Pin" onClick={() => void pin.pin(artifact.id)}>
                  +
                </button>
              )}
              {artifact.isEditable && artifact.id !== brief?.id ? (
                <button
                  type="button"
                  title="Rename"
                  onClick={() => {
                    const title = window.prompt("Board name", artifact.title);
                    if (!title?.trim()) return;
                    if (title.trim().toLowerCase() === "morning brief") {
                      setRenameError("Morning Brief is reserved. Choose another name.");
                      return;
                    }
                    setRenameError("");
                    void update.update(artifact.id, { title: title.trim() });

                  }}
                >
                  ✎
                </button>
              ) : null}
              {artifact.isOwner ? (
                <button
                  type="button"
                  title="Delete"
                  onClick={() => {
                    if (
                      window.confirm(`Delete "${artifact.title}"? This cannot be undone.`)
                    ) {
                      void remove.deleteArtifact(artifact.id);
                    }
                  }}
                >
                  ×
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      {hasMore ? <button type="button" onClick={loadMore}>Load more boards</button> : null}
    </section>
  );
}
