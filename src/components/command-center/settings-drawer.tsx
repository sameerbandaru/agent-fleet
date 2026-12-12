"use client";

import { useState } from "react";
import { updateSettingsAction } from "@/app/actions/triage";
import type { FleetSettings } from "@/lib/fleet-data";

export function SettingsDrawer(props: {
  open: boolean;
  settings: FleetSettings;
  mode: "live" | "demo";
  onClose: () => void;
  onSaved: (settings: FleetSettings) => void;
}) {
  if (!props.open) return null;
  return (
    <SettingsDrawerInner
      key={`${props.settings.dailyTokenBudget}-${props.settings.sessionTokenThreshold}-${props.settings.quietMinutes}`}
      {...props}
    />
  );
}

function SettingsDrawerInner({
  settings,
  mode,
  onClose,
  onSaved,
}: {
  settings: FleetSettings;
  mode: "live" | "demo";
  onClose: () => void;
  onSaved: (settings: FleetSettings) => void;
}) {
  const [budget, setBudget] = useState(settings.dailyTokenBudget?.toString() ?? "");
  const [threshold, setThreshold] = useState(String(settings.sessionTokenThreshold));
  const [quiet, setQuiet] = useState(String(settings.quietMinutes));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const disabled = mode === "demo" || saving;

  async function save() {
    const budgetValue = budget.trim() === "" ? null : Number(budget);
    const thresholdValue = Number(threshold);
    const quietValue = Number(quiet);
    if (
      (budgetValue !== null && (!Number.isFinite(budgetValue) || budgetValue <= 0)) ||
      !Number.isFinite(thresholdValue) ||
      thresholdValue <= 0 ||
      !Number.isFinite(quietValue) ||
      quietValue <= 0
    ) {
      setError("Use positive numbers for the thresholds.");
      return;
    }
    setSaving(true);
    setError(null);
    const result = await updateSettingsAction({
      dailyTokenBudget: budgetValue,
      sessionTokenThreshold: thresholdValue,
      quietMinutes: quietValue,
    });
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    onSaved({
      ...settings,
      dailyTokenBudget: budgetValue,
      sessionTokenThreshold: thresholdValue,
      quietMinutes: quietValue,
    });
  }

  return (
    <div className="fleet-drawer-overlay" onClick={onClose}>
      <section className="fleet-drawer fleet-settings" onClick={(event) => event.stopPropagation()}>
        <header className="fleet-drawer-header">
          <div>
            <div className="fleet-eyebrow">Preferences</div>
            <h2>Fleet settings</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <p className="fleet-settings-intro">
          Thresholds drive the Morning Brief and budget alerts. Changes apply to the next board
          refresh.
        </p>

        <label className="fleet-settings-field">
          <span>Daily token budget</span>
          <input
            type="number"
            min="1"
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
            placeholder="No budget"
            disabled={disabled}
          />
          <small>Leave blank to disable budget alerts.</small>
        </label>

        <label className="fleet-settings-field">
          <span>Expensive session threshold</span>
          <input
            type="number"
            min="1"
            value={threshold}
            onChange={(event) => setThreshold(event.target.value)}
            disabled={disabled}
          />
          <small>Tokens above this (or 3x the recent median) are flagged.</small>
        </label>

        <label className="fleet-settings-field">
          <span>Quiet session minutes</span>
          <input
            type="number"
            min="1"
            max="120"
            value={quiet}
            onChange={(event) => setQuiet(event.target.value)}
            disabled={disabled}
          />
          <small>A session with no activity this long is labeled “went quiet”.</small>
        </label>

        {mode === "demo" ? (
          <p className="fleet-settings-note">Settings are read-only in demo mode.</p>
        ) : null}
        {error ? <p className="fleet-notice">{error}</p> : null}

        <div className="fleet-drawer-actions">
          <button type="button" className="primary" onClick={() => void save()} disabled={disabled}>
            {saving ? "Saving…" : "Save settings"}
          </button>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </section>
    </div>
  );
}