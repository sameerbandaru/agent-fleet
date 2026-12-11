#!/usr/bin/env node
/**
 * Agent Fleet collector: reads local coding-agent session logs on this
 * machine and uploads normalized summaries to Supabase.
 *
 * Sources (all read locally, nothing is uploaded but the aggregates below):
 *   - Claude Code: JSONL session files under ~/.claude/projects
 *   - OpenCode: SQLite session table at ~/.local/share/opencode/opencode.db
 *   - Droid: per-session settings files under ~/.factory/sessions
 *
 * Uploaded per session: provider, ids, model, title, cwd, token totals,
 * tool-call/message counts, timestamps, status. Message contents and tool
 * inputs are counted, never sent.
 *
 * Usage:
 *   node collector/collect.mjs --dry-run   # parse + print aggregates only
 *   node collector/collect.mjs             # upload to Supabase
 *
 * Config (from environment, or the repo-root .env):
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, FLEET_USER_ID   (required to upload)
 */

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { join, basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const HOME = homedir();
const MACHINE = hostname();
const VERSION = "1.0.0";
const dryRun = process.argv.includes("--dry-run");

// --- config: process env wins, fall back to repo-root .env -------------------
function loadDotEnv() {
  const envPath = join(dirname(fileURLToPath(import.meta.url)), "..", ".env");
  if (!existsSync(envPath)) return {};
  const out = {};
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}
const fileEnv = loadDotEnv();
const cfg = (name) => process.env[name] || fileEnv[name] || undefined;

// --- helpers -----------------------------------------------------------------
const hourFloor = (d) => {
  const x = new Date(d);
  x.setMinutes(0, 0, 0);
  return x.toISOString();
};
const statusFor = (lastActivityMs) => {
  const age = Date.now() - lastActivityMs;
  if (age < 2 * 60000) return "running";
  if (age < 30 * 60000) return "idle";
  return "ended";
};

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const buckets = new Map();
function addBucket(startIso, provider, model, tokensIn, tokensOut) {
  if (!startIso || !Number.isFinite(new Date(startIso).getTime())) return;
  const key = `${hourFloor(startIso)}|${provider}|${model ?? ""}`;
  const cur = buckets.get(key) ?? {
    bucket_start: hourFloor(startIso),
    provider,
    model: model ?? null,
    tokens_in: 0,
    tokens_out: 0,
  };
  cur.tokens_in += tokensIn;
  cur.tokens_out += tokensOut;
  buckets.set(key, cur);
}

// --- Claude Code --------------------------------------------------------------
function parseClaude() {
  const root = join(HOME, ".claude", "projects");
  if (!existsSync(root)) return [];
  const files = walk(root)
    .filter((f) => f.endsWith(".jsonl"))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
    .slice(0, 300);
  const sessions = [];
  for (const file of files) {
    let title = null,
      cwd = null,
      first = null,
      last = null,
      tokensIn = 0,
      tokensOut = 0,
      cache = 0,
      toolCalls = 0,
      messages = 0;
    const models = new Map();
    let text;
    try {
      text = readFileSync(file, "utf8");
    } catch {
      continue;
    }
    for (const line of text.split("\n")) {
      if (!line.trim()) continue;
      let rec;
      try {
        rec = JSON.parse(line);
      } catch {
        continue;
      }
      if (rec.type === "ai-title") title = rec.aiTitle || rec.title || title;
      if (!cwd && rec.cwd) cwd = rec.cwd;
      if (rec.timestamp) {
        if (!first || rec.timestamp < first) first = rec.timestamp;
        if (!last || rec.timestamp > last) last = rec.timestamp;
      }
      if (rec.type === "user" || rec.type === "assistant") messages += 1;
      const msg = rec.message;
      if (rec.type === "assistant" && msg && typeof msg === "object") {
        const model = msg.model || "unknown";
        models.set(model, (models.get(model) ?? 0) + 1);
        const u = msg.usage;
        if (u && typeof u === "object") {
          const inp = u.input_tokens || 0;
          const out = u.output_tokens || 0;
          const cacheTok = (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
          tokensIn += inp;
          tokensOut += out;
          cache += cacheTok;
          addBucket(rec.timestamp, "claude-code", model, inp, out);
        }
        if (Array.isArray(msg.content)) {
          for (const block of msg.content) {
            if (block && block.type === "tool_use") toolCalls += 1;
          }
        }
      }
    }
    const sessionId = basename(file, ".jsonl");
    const topModel = [...models.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    const lastMs = last ? new Date(last).getTime() : statSync(file).mtimeMs;
    sessions.push({
      provider: "claude-code",
      provider_session_id: sessionId,
      model: topModel,
      title: title || `Claude Code session ${sessionId.slice(0, 8)}`,
      cwd,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      cache_tokens: cache,
      tool_calls: toolCalls,
      message_count: messages,
      started_at: first,
      last_activity_at: last || new Date(lastMs).toISOString(),
      ended_at: statusFor(lastMs) === "ended" ? new Date(lastMs).toISOString() : null,
      status: statusFor(lastMs),
      source_path: file.replaceAll("\\", "/").replace(HOME.replaceAll("\\", "/"), "~"),
    });
  }
  return sessions;
}

// --- OpenCode (SQLite) ---------------------------------------------------------
async function parseOpenCode() {
  const dbPath = join(HOME, ".local", "share", "opencode", "opencode.db");
  if (!existsSync(dbPath)) return [];
  let DatabaseSync;
  try {
    ({ DatabaseSync } = await import("node:sqlite"));
  } catch {
    console.warn("[collector] node:sqlite unavailable in this Node build — skipping OpenCode");
    return [];
  }
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const rows = db
      .prepare(
        `SELECT id, title, directory, agent, model, cost,
                tokens_input, tokens_output, tokens_reasoning,
                tokens_cache_read, tokens_cache_write,
                time_created, time_updated, time_archived
         FROM session ORDER BY time_updated DESC LIMIT 200`,
      )
      .all();
    const counts = db
      .prepare(
        `SELECT session_id, COUNT(*) AS n FROM message
         WHERE session_id IN (${rows.map(() => "?").join(",")})
         GROUP BY session_id`,
      )
      .all(...rows.map((r) => r.id));
    const msgCounts = new Map(counts.map((r) => [r.session_id, Number(r.n)]));

    return rows.map((r) => {
      let model = null;
      try {
        const parsed = typeof r.model === "string" ? JSON.parse(r.model) : r.model;
        model = parsed?.id || (typeof r.model === "string" ? r.model : null);
      } catch {
        model = typeof r.model === "string" ? r.model : null;
      }
      const started = r.time_created ? new Date(Number(r.time_created)).toISOString() : null;
      const lastMs = Number(r.time_updated || r.time_created || 0);
      const status = r.time_archived ? "ended" : statusFor(lastMs);
      const tokensIn = Number(r.tokens_input || 0);
      const tokensOut = Number(r.tokens_output || 0) + Number(r.tokens_reasoning || 0);
      addBucket(started, "opencode", model, tokensIn, tokensOut);
      return {
        provider: "opencode",
        provider_session_id: String(r.id),
        model,
        title: r.title || `OpenCode session ${String(r.id).slice(0, 12)}`,
        cwd: r.directory || null,
        tokens_in: tokensIn,
        tokens_out: tokensOut,
        cache_tokens: Number(r.tokens_cache_read || 0) + Number(r.tokens_cache_write || 0),
        tool_calls: 0,
        message_count: msgCounts.get(r.id) ?? 0,
        started_at: started,
        last_activity_at: lastMs ? new Date(lastMs).toISOString() : started,
        ended_at: r.time_archived ? new Date(Number(r.time_archived)).toISOString() : null,
        status,
        source_path: `opencode.db:session/${r.id}`,
      };
    });
  } finally {
    db.close();
  }
}

// --- Droid ---------------------------------------------------------------------
function decodeDroidCwd(dirName) {
  // "-C-Users-SK-proj" -> "C:/Users/SK/proj" (best-effort; hyphens in the
  // original path are indistinguishable from separators).
  return dirName.replace(/^-/, "").replaceAll("-", "/");
}

function parseDroid() {
  const root = join(HOME, ".factory", "sessions");
  if (!existsSync(root)) return [];
  const sessions = [];
  for (const projectDir of readdirSync(root, { withFileTypes: true })) {
    if (!projectDir.isDirectory()) continue;
    const cwd = decodeDroidCwd(projectDir.name);
    for (const file of readdirSync(join(root, projectDir.name))) {
      if (!file.endsWith(".settings.json") || file.endsWith(".bak")) continue;
      const settingsPath = join(root, projectDir.name, file);
      let settings;
      try {
        settings = JSON.parse(readFileSync(settingsPath, "utf8"));
      } catch {
        continue;
      }
      const stem = file.replace(/\.settings\.json$/, "");
      const usage = settings.tokenUsage && typeof settings.tokenUsage === "object" ? settings.tokenUsage : {};
      const tokensIn = Number(usage.inputTokens || 0);
      const tokensOut = Number(usage.outputTokens || 0) + Number(usage.thinkingTokens || 0);
      const cache = Number(usage.cacheCreationTokens || 0) + Number(usage.cacheReadTokens || 0);
      const stat = statSync(join(root, projectDir.name, `${stem}.jsonl`));
      const lastActivity = stat.mtime;
      // Timestamps/tool-call hints from the .jsonl twin (structure only).
      let first = null,
        last = null,
        toolCalls = 0,
        messages = 0;
      const jsonl = join(root, projectDir.name, `${stem}.jsonl`);
      if (existsSync(jsonl)) {
        try {
          for (const line of readFileSync(jsonl, "utf8").split("\n")) {
            if (!line.trim()) continue;
            let rec;
            try {
              rec = JSON.parse(line);
            } catch {
              continue;
            }
            const ts = rec.timestamp || rec.time || rec.createdAt;
            if (typeof ts === "string") {
              if (!first || ts < first) first = ts;
              if (!last || ts > last) last = ts;
            }
            if (rec.type === "user" || rec.type === "assistant" || rec.role) messages += 1;
            if (rec.toolName || rec.toolUse || rec.tool_call || String(rec.type || "").includes("tool")) {
              toolCalls += 1;
            }
          }
        } catch {
          /* keep settings-only data */
        }
      }
      const started = first || stat.birthtime.toISOString();
      const lastIso = last || lastActivity.toISOString();
      const model = typeof settings.model === "string" ? settings.model : null;
      addBucket(started, "droid", model, tokensIn, tokensOut);
      sessions.push({
        provider: "droid",
        provider_session_id: stem,
        model,
        title: `Droid session ${stem.slice(0, 8)}`,
        cwd,
        tokens_in: tokensIn,
        tokens_out: tokensOut,
        cache_tokens: cache,
        tool_calls: toolCalls,
        message_count: messages,
        started_at: started,
        last_activity_at: lastIso,
        ended_at: statusFor(new Date(lastIso).getTime()) === "ended" ? lastIso : null,
        status: statusFor(new Date(lastIso).getTime()),
        source_path: settingsPath.replaceAll("\\", "/").replace(HOME.replaceAll("\\", "/"), "~"),
      });
    }
  }
  return sessions;
}

// --- upload ---------------------------------------------------------------------
async function postgrest(cfg, pathAndQuery, { method, body, prefer }) {
  const res = await fetch(`${cfg.url}/rest/v1/${pathAndQuery}`, {
    method,
    headers: {
      apikey: cfg.serviceKey,
      Authorization: `Bearer ${cfg.serviceKey}`,
      "Content-Type": "application/json",
      Prefer: prefer,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const text = (await res.text()).slice(0, 300);
    throw new Error(`Supabase ${method} ${pathAndQuery.split("?")[0]} -> ${res.status}: ${text}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function ensureAgent(cfg, provider) {
  const q = `fleet_agents?select=id&user_id=eq.${cfg.userId}&provider=eq.${encodeURIComponent(provider)}&machine_name=eq.${encodeURIComponent(MACHINE)}`;
  const found = await postgrest(cfg, q, { method: "GET", prefer: "return=representation" });
  const now = new Date().toISOString();
  if (Array.isArray(found) && found[0]?.id) {
    await postgrest(cfg, `fleet_agents?id=eq.${found[0].id}`, {
      method: "PATCH",
      body: { last_seen_at: now, collector_version: VERSION },
      prefer: "return=minimal",
    });
    return found[0].id;
  }
  const inserted = await postgrest(cfg, "fleet_agents", {
    method: "POST",
    body: {
      user_id: cfg.userId,
      provider,
      machine_name: MACHINE,
      collector_version: VERSION,
      last_seen_at: now,
    },
    prefer: "return=representation",
  });
  return inserted[0].id;
}

async function upload(cfg, sessions) {
  const agentIds = new Map();
  for (const provider of new Set(sessions.map((s) => s.provider))) {
    agentIds.set(provider, await ensureAgent(cfg, provider));
  }
  const rows = sessions.map((s) => ({
    user_id: cfg.userId,
    agent_id: agentIds.get(s.provider) ?? null,
    ...s,
  }));
  for (let i = 0; i < rows.length; i += 100) {
    await postgrest(cfg, "agent_sessions?on_conflict=user_id,provider,provider_session_id", {
      method: "POST",
      body: rows.slice(i, i + 100),
      prefer: "resolution=merge-duplicates,return=minimal",
    });
  }
  const bucketRows = [...buckets.values()].map((b) => ({ user_id: cfg.userId, ...b }));
  for (let i = 0; i < bucketRows.length; i += 100) {
    await postgrest(cfg, "usage_buckets?on_conflict=user_id,bucket_start,provider,model", {
      method: "POST",
      body: bucketRows.slice(i, i + 100),
      prefer: "resolution=merge-duplicates,return=minimal",
    });
  }
  return { sessions: rows.length, buckets: bucketRows.length };
}

// --- main -----------------------------------------------------------------------
const url = cfg("SUPABASE_URL") || cfg("NEXT_PUBLIC_SUPABASE_URL");
const serviceKey = cfg("SUPABASE_SERVICE_ROLE_KEY");
const userId = cfg("FLEET_USER_ID");

const claude = parseClaude();
const opencode = await parseOpenCode();
const droid = parseDroid();
const all = [...claude, ...opencode, ...droid];

const summary = {};
for (const s of all) {
  const cur = summary[s.provider] ?? { sessions: 0, tokensIn: 0, tokensOut: 0 };
  cur.sessions += 1;
  cur.tokensIn += s.tokens_in;
  cur.tokensOut += s.tokens_out;
  summary[s.provider] = cur;
}

if (dryRun) {
  console.log(JSON.stringify({ dryRun: true, machine: MACHINE, providers: summary, usageBuckets: buckets.size }, null, 2));
} else {
  if (!url || !serviceKey || !userId) {
    console.error(
      "Missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / FLEET_USER_ID. " +
        "Set them in the environment or repo-root .env (see .env.example), or run with --dry-run.",
    );
    process.exit(1);
  }
  const result = await upload({ url: url.replace(/\/$/, ""), serviceKey, userId }, all);
  console.log(JSON.stringify({ uploaded: result, providers: summary }, null, 2));
}
