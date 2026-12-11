"use client";

import {
  useArtifactDelete,
  useArtifactList,
  useArtifactPin,
  useArtifactUnpin,
  useArtifactUpdate,
} from "@openuidev/react-ui/cloud";

interface ViewsRailProps {
  activeId?: string;
  mode: "live" | "demo";
  building: boolean;
  onSelect: (id: string) => void;
  onBuild: () => void;
}

export function ViewsRail({ activeId, mode, building, onSelect, onBuild }: ViewsRailProps) {
  const { artifacts, isLoading, error, refresh } = useArtifactList({
    filter: { type: "dashboard" },
  });
  const pin = useArtifactPin();
  const unpin = useArtifactUnpin();
  const remove = useArtifactDelete();
  const update = useArtifactUpdate();

  return (
    <aside className="fleet-rail">
      <div className="fleet-rail-brand">
        <span className="fleet-brand-mark">AF</span>
        <div>
          <div className="fleet-brand-title">Agent Fleet</div>
          <div className="fleet-brand-sub">
            {mode === "live" ? "Live from Supabase" : "Demo fleet"}
          </div>
        </div>
      </div>

      <button
        type="button"
        className="fleet-build-button"
        onClick={onBuild}
        disabled={building}
      >
        {building ? "Building…" : "+ New Morning Brief"}
      </button>

      <div className="fleet-rail-label">Views</div>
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
              {artifact.isEditable ? (
                <button
                  type="button"
                  title="Rename"
                  onClick={() => {
                    const title = window.prompt("Board name", artifact.title);
                    if (title?.trim()) void update.update(artifact.id, { title: title.trim() });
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
    </aside>
  );
}