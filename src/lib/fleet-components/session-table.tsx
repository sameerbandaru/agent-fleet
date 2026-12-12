"use client";

import { useEffect, useMemo, useState } from "react";
import { defineComponent } from "@openuidev/react-lang";
import { z } from "zod/v4";
import { useFleetActions } from "../fleet-action-context";
import {
  chipStyle,
  formatCompact,
  formatUsd,
  inputStyle,
  mutedStyle,
  panelStyle,
  titleStyle,
} from "../fleet-theme";

const rowSchema = z.object({
  id: z.string(),
  title: z.string(),
  provider: z.string(),
  model: z.string().nullable().optional(),
  status: z.string().optional(),
  tokensIn: z.number().optional(),
  tokensOut: z.number().optional(),
  toolCalls: z.number().optional(),
  startedLabel: z.string().optional(),
  cwd: z.string().nullable().optional(),
  costUsd: z.number().nullable().optional(),
});

export const SessionTable = defineComponent({
  name: "SessionTable",
  description:
    "Searchable, sortable session table. Pass rows from get_session_table. Row click opens detail.",
  props: z.object({
    rows: z.array(rowSchema),
    title: z.string().optional(),
  }),
  component: function SessionTableView({ props }) {
    const actions = useFleetActions();
    const [search, setSearch] = useState("");
    const [provider, setProvider] = useState("all");
    const [sort, setSort] = useState<"started" | "tokens" | "tools">("started");

    useEffect(() => {
      if (actions?.filter?.provider) setProvider(actions.filter.provider);
    }, [actions?.filter?.provider]);

    const rowsData = useMemo(() => props.rows ?? [], [props.rows]);
    const providers = useMemo(
      () => ["all", ...Array.from(new Set(rowsData.map((r) => r.provider)))],
      [rowsData],
    );

    const rows = useMemo(() => {
      let out = rowsData.filter(
        (r) =>
          (provider === "all" || r.provider === provider) &&
          (search === "" ||
            r.title.toLowerCase().includes(search.toLowerCase()) ||
            (r.cwd ?? "").toLowerCase().includes(search.toLowerCase())),
      );
      if (sort === "tokens") {
        out = [...out].sort(
          (a, b) =>
            (b.tokensIn ?? 0) + (b.tokensOut ?? 0) - ((a.tokensIn ?? 0) + (a.tokensOut ?? 0)),
        );
      }
      if (sort === "tools") {
        out = [...out].sort((a, b) => (b.toolCalls ?? 0) - (a.toolCalls ?? 0));
      }
      return out;
    }, [rowsData, provider, search, sort]);

    return (
      <div style={panelStyle}>
        {props.title ? <div style={{ ...titleStyle, marginBottom: 12 }}>{props.title}</div> : null}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search sessions"
            aria-label="Search sessions"
            style={{ ...inputStyle, minWidth: 180 }}
          />
          {providers.map((p) => (
            <button
              key={p}
              type="button"
              style={chipStyle(provider === p)}
              onClick={() => setProvider(p)}
            >
              {p}
            </button>
          ))}
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as "started" | "tokens" | "tools")}
            aria-label="Sort sessions"
            style={inputStyle}
          >
            <option value="started">Newest</option>
            <option value="tokens">Most tokens</option>
            <option value="tools">Most tools</option>
          </select>
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--fleet-muted, #9aa3b8)" }}>
                <th style={{ padding: "6px 8px" }}>Session</th>
                <th style={{ padding: "6px 8px" }}>Provider</th>
                <th style={{ padding: "6px 8px" }}>Model</th>
                <th style={{ padding: "6px 8px" }}>Status</th>
                <th style={{ padding: "6px 8px", textAlign: "right" }}>Tokens in/out</th>
                <th style={{ padding: "6px 8px", textAlign: "right" }}>Tools</th>
                <th style={{ padding: "6px 8px", textAlign: "right" }}>Cost</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  tabIndex={0}
                  onClick={() => actions?.openSession?.(r.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") actions?.openSession?.(r.id);
                  }}
                  style={{
                    borderTop: "1px solid var(--fleet-border, #2a3042)",
                    cursor: actions?.openSession ? "pointer" : "default",
                  }}
                >
                  <td style={{ padding: "8px" }}>
                    <div style={{ color: "var(--fleet-text, #e8ecf4)" }}>{r.title}</div>
                    <div style={mutedStyle}>{r.cwd ?? "—"}</div>
                  </td>
                  <td style={{ padding: "8px" }}>{r.provider}</td>
                  <td style={{ padding: "8px" }}>{r.model ?? "—"}</td>
                  <td style={{ padding: "8px" }}>{r.status ?? "—"}</td>
                  <td style={{ padding: "8px", textAlign: "right" }}>
                    {formatCompact(r.tokensIn)} / {formatCompact(r.tokensOut)}
                  </td>
                  <td style={{ padding: "8px", textAlign: "right" }}>{r.toolCalls ?? 0}</td>
                  <td style={{ padding: "8px", textAlign: "right" }}>{formatUsd(r.costUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 ? (
            <div style={{ ...mutedStyle, padding: 16 }}>No sessions match.</div>
          ) : null}
        </div>
      </div>
    );
  },
});