import type { CSSProperties } from "react";
import Link from "next/link";
import { getFleetData } from "@/lib/fleet-data";

export const dynamic = "force-dynamic";

const page: CSSProperties = {
  minHeight: "100vh",
  background: "#11141f",
  color: "#e8ecf4",
  fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
  padding: "28px clamp(16px, 4vw, 44px) 48px",
};
const panel: CSSProperties = {
  border: "1px solid #3a405c",
  background: "#232738",
  borderRadius: 14,
  padding: 18,
};
const muted: CSSProperties = { color: "#9aa3b8", fontSize: 13 };
const h2: CSSProperties = { fontSize: 18, fontWeight: 700, margin: "0 0 12px" };

function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

function dotColor(status: string): string {
  return status === "running" ? "#3fb96f" : status === "idle" ? "#f5a623" : "#6b7280";
}

export default async function Page() {
  const data = await getFleetData();
  const maxBucket = Math.max(1, ...data.buckets.map((b) => b.tokens));
  const stats: Array<[string, string]> = [
    ["Active agents", String(data.summary.agentsActive)],
    ["Sessions (24h)", String(data.summary.sessions24h)],
    ["Tokens in", fmt(data.summary.tokensIn)],
    ["Tokens out", fmt(data.summary.tokensOut)],
    ["Top model", data.summary.topModel ?? "—"],
  ];

  return (
    <main style={page}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 30, margin: "0 0 6px" }}>Agent Fleet Cockpit</h1>
          <p style={{ ...muted, margin: 0 }}>
            Claude Code, OpenCode, and Droid sessions in one place.{" "}
            {data.mode === "demo" ? "Showing demo data — connect Supabase to see your real fleet." : "Live from Supabase."}
          </p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <span
            style={{
              border: `1px solid ${data.mode === "live" ? "#3fb96f" : "#f5c542"}`,
              color: data.mode === "live" ? "#3fb96f" : "#f5c542",
              borderRadius: 999,
              padding: "3px 12px",
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            {data.mode === "live" ? "Live data" : "Demo data"}
          </span>
          <Link
            href="/chat"
            style={{
              background: "#2f6fed",
              color: "#fff",
              borderRadius: 10,
              padding: "9px 16px",
              textDecoration: "none",
              fontWeight: 700,
              fontSize: 14,
            }}
          >
            Ask your fleet →
          </Link>
        </div>
      </header>

      <section style={{ ...panel, marginTop: 22 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 28 }}>
          {stats.map(([label, value]) => (
            <div key={label}>
              <div style={{ fontSize: 26, fontWeight: 800 }}>{value}</div>
              <div style={muted}>{label}</div>
            </div>
          ))}
        </div>
      </section>

      <h2 style={{ ...h2, marginTop: 28 }}>Agents</h2>
      <section style={{ display: "flex", flexWrap: "wrap", gap: 14 }}>
        {data.agents.map((a) => (
          <article key={a.id} style={{ ...panel, flex: "1 1 240px", minWidth: 220 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ width: 10, height: 10, borderRadius: 999, background: dotColor(a.status), display: "inline-block" }} />
              <strong>{a.name}</strong>
              <span style={muted}>{a.status}</span>
            </div>
            <div style={{ ...muted, lineHeight: 1.75, marginTop: 8 }}>
              <div>Model: {a.model ?? "—"}</div>
              <div>Sessions (24h): {a.sessions24h}</div>
              <div>Tokens (24h): {fmt(a.tokens)}</div>
              <div>Last active: {a.lastActiveLabel}</div>
              {a.machineName ? <div>Machine: {a.machineName}</div> : null}
            </div>
          </article>
        ))}
        {data.agents.length === 0 ? <p style={muted}>No agents collected yet. Run the collector below.</p> : null}
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 14, marginTop: 28 }}>
        <section style={panel}>
          <h2 style={h2}>Token usage, last 24 hours</h2>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 150 }}>
            {data.buckets.map((b, i) => (
              <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, height: "100%", justifyContent: "flex-end" }}>
                <div style={{ width: "100%", height: `${Math.max(4, (b.tokens / maxBucket) * 100)}%`, background: "#4f8ff7", borderRadius: "4px 4px 0 0" }} />
                <div style={{ ...muted, fontSize: 9 }}>{i % 3 === 0 ? b.label : ""}</div>
              </div>
            ))}
          </div>
          {data.buckets.length === 0 ? <p style={muted}>No usage buckets yet.</p> : null}
        </section>

        <section style={panel}>
          <h2 style={h2}>Feed your fleet</h2>
          <p style={{ ...muted, lineHeight: 1.6 }}>
            The collector reads Claude Code, OpenCode, and Droid session logs on this machine and uploads
            normalized summaries (titles, models, token totals — never message contents) to Supabase.
          </p>
          <pre style={{ background: "#141824", borderRadius: 10, padding: 12, fontSize: 12, overflowX: "auto", whiteSpace: "pre-wrap" }}>
            {`# fill SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / FLEET_USER_ID in .env first
node collector/collect.mjs --dry-run   # preview aggregates, uploads nothing
node collector/collect.mjs             # upload to Supabase`}
          </pre>
          <p style={muted}>
            Updated {new Date(data.generatedAt).toLocaleString()} · <Link href="/" style={{ color: "#7fb2f0" }}>Refresh</Link>
          </p>
        </section>
      </div>

      <h2 style={{ ...h2, marginTop: 28 }}>Recent sessions</h2>
      <section style={{ ...panel, padding: 0, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ background: "#191d2b", textAlign: "left" }}>
              {["Session", "Provider", "Model", "Status", "Tokens in/out", "Tools", "Started"].map((h) => (
                <th key={h} style={{ padding: "10px 12px", fontWeight: 700 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.sessions.slice(0, 15).map((s) => (
              <tr key={s.id} style={{ borderTop: "1px solid #3a405c" }}>
                <td style={{ padding: "9px 12px" }}>
                  <div style={{ fontWeight: 600 }}>{s.title}</div>
                  {s.cwd ? <div style={{ ...muted, fontSize: 12 }}>{s.cwd}</div> : null}
                </td>
                <td style={{ padding: "9px 12px" }}>{s.provider}</td>
                <td style={{ padding: "9px 12px" }}>{s.model ?? "—"}</td>
                <td style={{ padding: "9px 12px" }}>
                  <span style={{ color: dotColor(s.status), fontWeight: 700 }}>●</span> {s.status}
                </td>
                <td style={{ padding: "9px 12px" }}>{fmt(s.tokensIn)} / {fmt(s.tokensOut)}</td>
                <td style={{ padding: "9px 12px" }}>{s.toolCalls}</td>
                <td style={{ padding: "9px 12px" }}>{s.startedLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.sessions.length === 0 ? (
          <p style={{ ...muted, padding: 16 }}>No sessions yet. Run the collector to populate this board.</p>
        ) : null}
      </section>
    </main>
  );
}
