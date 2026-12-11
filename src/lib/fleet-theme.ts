import type { CSSProperties } from "react";
import { formatCompact, formatUsd } from "./format";

export const panelStyle: CSSProperties = {
  border: "1px solid var(--fleet-border, #2a3042)",
  background: "var(--fleet-panel, #141824)",
  borderRadius: 14,
  padding: 16,
  color: "var(--fleet-text, #e8ecf4)",
};

export const mutedStyle: CSSProperties = {
  color: "var(--fleet-muted, #9aa3b8)",
  fontSize: 12,
};

export const titleStyle: CSSProperties = {
  color: "var(--fleet-text, #e8ecf4)",
  fontWeight: 700,
  fontSize: 15,
};

export const labelStyle: CSSProperties = {
  color: "var(--fleet-muted, #9aa3b8)",
  fontSize: 10,
  textTransform: "uppercase",
  letterSpacing: 1.2,
  fontWeight: 700,
};

export const inputStyle: CSSProperties = {
  background: "var(--fleet-panel-2, #1a1f2e)",
  border: "1px solid var(--fleet-border, #2a3042)",
  borderRadius: 8,
  color: "var(--fleet-text, #e8ecf4)",
  padding: "6px 10px",
  fontSize: 12,
  outline: "none",
};

export function buttonStyle(kind: "primary" | "ghost" | "danger" = "ghost"): CSSProperties {
  const base: CSSProperties = {
    borderRadius: 8,
    padding: "6px 12px",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: 12,
    border: "1px solid var(--fleet-border, #2a3042)",
  };
  if (kind === "primary") {
    return {
      ...base,
      background: "var(--fleet-accent, #f97316)",
      color: "#111318",
      border: "1px solid transparent",
    };
  }
  if (kind === "danger") {
    return { ...base, background: "transparent", color: "var(--fleet-danger, #f27d8d)" };
  }
  return {
    ...base,
    background: "var(--fleet-panel-2, #1a1f2e)",
    color: "var(--fleet-text, #e8ecf4)",
  };
}

export function chipStyle(active: boolean): CSSProperties {
  return {
    ...buttonStyle(active ? "primary" : "ghost"),
    padding: "4px 9px",
    fontSize: 11,
  };
}

export function severityColor(severity?: string): string {
  if (severity === "critical" || severity === "danger") return "var(--fleet-danger, #f27d8d)";
  if (severity === "high" || severity === "warning") return "var(--fleet-warning, #f5c542)";
  if (severity === "medium") return "var(--fleet-accent, #f97316)";
  return "var(--fleet-info, #60a5fa)";
}

export { formatCompact, formatUsd };