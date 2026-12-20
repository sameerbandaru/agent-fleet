"use client";
import { useState, useEffect, useRef, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { OpenUICloudProvider } from "@openuidev/react-ui/cloud";
import {
  Sunrise,
  Moon,
  Sun,
  Inbox,
  Layers3,
  ChartNoAxesColumn,
  Users,
  SlidersHorizontal,
  ArrowUp,
  ArrowUpRight,
  RefreshCw,
  MessageSquare,
  Menu,
  ChevronRight,
  Check,
  Activity,
  Sparkles,
  Pin,
  RotateCcw,
  Coins,
  Clock3,
  ArrowRight,
  GitCompareArrows,
  NotebookPen,
  History,
  Gauge,
} from "lucide-react";
import { FleetMark } from "@/components/fleet-mark";
import { CollisionRadar } from "./collision-radar";
import { DecisionCards } from "./decision-cards";
import { ShipCheckReplay } from "./ship-check-replay";
import { decisionStorageKey } from "@/lib/decision-cards";
import { OvernightReplay } from "./overnight-replay";
import { BudgetReserve } from "./budget-reserve";
import { ReviewHero } from "./review-hero";
import { DemoReplayBoard } from "./demo-replay-board";
import { matchesReviewEvidence, reviewEvidence, type ReviewEvidence } from "@/lib/review-evidence";
import { demoReplayInput } from "@/lib/demo-replay";
import { ViewsRail } from "./views-rail";
import { FleetCanvas } from "./fleet-canvas";
import { FleetActionProvider } from "./fleet-action-provider";
import { SessionDialog, type SessionTab } from "./session-dialog";
import { TokenSummary } from "./token-report";
import { handoffRequest, type Destination } from "@/lib/session-insights";
import type { DashboardArtifactRef } from "@/components/agent-chat";
import {
  buildTriage,
  isSessionReviewed,
  type TriageInput,
  type TriageItem,
} from "@/lib/triage-rules";
import type { FleetSession, FleetSettings, TriageState } from "@/lib/fleet-data";
import { formatCompact as fmt, formatUsd } from "@/lib/format";
import {
  tokens,
  price,
  labels,
  routeQuestion,
  type View,
} from "@/lib/workspace";
import {
  createMorningBriefAction,
  generateBoardAction,
} from "@/app/actions/dashboards";
import {
  markReviewedAction,
  pinSessionAction,
  recordVisitAction,
  saveTriageNoteAction,
  snoozeSessionAction,
  updateSettingsAction,
} from "@/app/actions/triage";
import "./workspace.css";

type Input = TriageInput & { settings: FleetSettings };
type UsagePoint = { provider: string; tokens: number; costUsd: number | null };
type Scope = "today-tokens" | "today-cost" | "24h" | "recently-synced";
type Props = { demo: boolean; input: Input; cost: number | null; liveUnavailable?: boolean; dailyUsage?: UsagePoint[]; shipCheckReplay?: boolean };
type Local = { states: Input["states"]; settings: Input["settings"] };
const key = "agent-fleet-sandbox-v2";
const icons = {
  brief: Sunrise,
  inbox: Inbox,
  sessions: Layers3,
  spend: ChartNoAxesColumn,
  agents: Users,
  settings: SlidersHorizontal,
  collision: GitCompareArrows,
  decisions: NotebookPen,
  overnight: History,
  reserve: Gauge,
};
const views = Object.keys(icons) as (keyof typeof icons)[];
const suggestions = [
  "What needs me today?",
  "Where did my tokens go?",
  "Compare my agents",
  "Prepare a handoff",
  "Set a 1M token budget",
];
export function CommandCenter(props: Props) {
  if (props.liveUnavailable) return (
    <main className="desk"><h1>Fleet data unavailable</h1><p>Your live data could not be refreshed. No sample data has been substituted.</p><p><Link href="/">Try again</Link></p><Link href="/?demo=1">Open the sample replay</Link></main>
  );
  const workspace = <Workspace {...props} />;
  return props.demo ? (
    workspace
  ) : (
    <OpenUICloudProvider token="/api/frontend-token">
      {workspace}
    </OpenUICloudProvider>
  );
}

function Workspace({ demo, input: sourceInput, cost, dailyUsage, shipCheckReplay }: Props) {
  const [day, setDay] = useState<1 | 2>(1);
  const input = demo ? demoReplayInput(sourceInput, day) : sourceInput;
  const [scope, setScope] = useState<Scope>();
  const router = useRouter();
  const [refreshing, transition] = useTransition();
  const [local, setLocal] = useState<Local | null>(null);
  const [view, setView] = useState<View>("brief");
  const [decisionSession, setDecisionSession] = useState<FleetSession>();
  const [dark, setDark] = useState(false);
  const [detail, open] = useState<string | null>(null);
  const [inspectedEvidence, setInspectedEvidence] = useState<ReviewEvidence | null>(null);
  const [tab, setTab] = useState<SessionTab>("Overview");
  const [handoffMode, setHandoffMode] = useState(false);
  const [destination, setDestination] = useState<Destination>();
  const [menu, toggle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, notify] = useState("");
  const [question, setQuestion] = useState("");
  const [filter, filterBy] = useState<{ provider?: string; search?: string }>(
    {},
  );
  const [draft, setDraft] = useState<number | null>(null);
  const [board, setBoard] = useState<DashboardArtifactRef | null>(null);
  const [sampleSaved, setSampleSaved] = useState(false);
  const [revision, bump] = useState(0);
  const [building, setBuilding] = useState(false);
  const request = useRef(0);
  const bar = useRef<HTMLInputElement>(null);
  const since = (() => {
    const { lastVisitAt, previousVisitAt } = input.settings;
    return !demo &&
      previousVisitAt &&
      lastVisitAt &&
      input.now - Date.parse(lastVisitAt) < 1800000
      ? previousVisitAt
      : lastVisitAt;
  })();
  const [wallNow, setNow] = useState(input.now);
  const now = demo ? input.now : wallNow;
  useEffect(() => {
    function restoreSandbox() {
      try {
        setSampleSaved(localStorage.getItem("agent-fleet-sample-board") === "saved");
        const saved = localStorage.getItem(key);
        if (saved) {
          const data = JSON.parse(saved);
          if (data?.settings && data?.states) setLocal(data);
        }
      } catch {
        notify("Sandbox storage is unavailable.");
      }
    }
    if (demo) {
      queueMicrotask(restoreSandbox);
    } else
      void recordVisitAction().catch(() =>
        notify("Could not record this visit."),
      );
    queueMicrotask(() => {
      try {
        const savedTheme = localStorage.getItem("agent-fleet-theme");
        if (savedTheme === "dark" || savedTheme === "light") {
          setDark(savedTheme === "dark");
        }
      } catch {
        // Theme persistence is best-effort.
      }
    });
    const timer = setInterval(() => setNow(Date.now()), 60000);
    function shortcut(e: KeyboardEvent) {
      if (e.key === "Escape") toggle(false);
      if (
        e.target instanceof HTMLElement &&
        (e.target.matches("input,textarea,select") ||
          e.target.isContentEditable)
      )
        return;
      if (e.key === "/" || ((e.ctrlKey || e.metaKey) && e.key === "k")) {
        e.preventDefault();
        bar.current?.focus();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", shortcut);
    };
  }, [demo]);
  const { settings, states } = local ?? input;
  const { sessions, agents, todayTokens } = input;
  const lastSync = agents.flatMap((a) => a.lastSeenAt ? [a.lastSeenAt] : []).sort().at(-1);
  const syncLabel = lastSync ? `Synced ${new Date(lastSync).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : "No sync recorded";
  const syncDelayed = !lastSync || now - Date.parse(lastSync) > 15 * 60_000;
  const reviewStates = states;
  const triage = buildTriage({ ...input, settings, states: reviewStates, now });
  const all = [...triage.pinned, ...triage.items];
  const selected = sessions.find((s) => s.id === detail);
  const recent = sessions.filter(
    (s) =>
      s.lastActivityAt &&
      Date.parse(s.lastActivityAt) >
        (since ? Date.parse(since) : now - 86400000),
  );
  const name = (provider: string) =>
    agents.find((a) => a.provider === provider)?.name ?? provider;
  const providers = Array.from(
    new Set([
      ...agents.map((a) => a.provider),
      ...sessions.map((s) => s.provider),
    ]),
  );
  const totals = providers
    .map((provider) => {
      const rows = sessions.filter((s) => s.provider === provider);
      return {
        provider,
        rows,
        total: rows.reduce((n, s) => n + tokens(s), 0),
        calls: rows.reduce((n, s) => n + s.toolCalls, 0),
        cost:
          rows.length && rows.every((s) => price(s) !== null)
            ? rows.reduce((n, s) => n + (price(s) ?? 0), 0)
            : null,
      };
    })
    .sort((a, b) => b.total - a.total);
  const sum = totals.reduce((n, t) => n + t.total, 0);
  function go(next: View, provider?: string, nextScope?: Scope, search?: string) {
    setScope(nextScope);
    setDecisionSession(undefined);
    setHandoffMode(false);
    request.current++;
    setBuilding(false);
    setView(next);
    filterBy({ provider, search });
    toggle(false);
    open(null);
    notify("");
    setDraft(null);
    window.scrollTo(0, 0);
  }
  function refresh() {
    bump((v) => v + 1);
    if (!demo) transition(() => router.refresh());
  }
  function persist(data: Local | null) {
    setLocal(data);
    try {
      if (data) localStorage.setItem(key, JSON.stringify(data));
      else localStorage.removeItem(key);
    } catch {
      notify("Changes only last until this tab closes.");
    }
  }
  async function save(
    run: () => Promise<{ ok: boolean; error?: string; stale?: boolean }>,
    data: Local,
    success: string,
  ) {
    setBusy(true);
    notify("");
    try {
      if (!demo) {
        const result = await run();
        if (!result.ok) {
          if (result.stale) refresh();
          notify(result.error ?? "Could not save changes.");
          return;
        }
        refresh();
      }
      open(null);
      notify(success);
      if (demo) persist(data);
    } catch (e) {
      notify(e instanceof Error ? e.message : "Could not save changes.");
    } finally {
      setBusy(false);
    }
  }
  function change(id: string, patch: Partial<TriageState>) {
    if (demo && patch.snoozedUntil) patch = { ...patch, snoozedUntil: new Date(now + 3_600_000).toISOString() };
    if (demo && patch.reviewedAt && selected) patch = { ...patch, reviewedAt: selected.lastActivityAt ?? new Date(now).toISOString(), reviewedEvidence: reviewEvidence(selected) };
    const state = states[id] ?? {
      sessionId: id,
      pinned: false,
      note: null,
      reviewedAt: null,
      snoozedUntil: null,
    };
    void save(
      () =>
        patch.reviewedAt
          ? (inspectedEvidence ? markReviewedAction(id, inspectedEvidence, patch.note ?? undefined) : Promise.resolve({ ok: false, error: "Open the session before reviewing it." }))
          : patch.snoozedUntil
            ? snoozeSessionAction(id, 60)
            : patch.pinned !== undefined
              ? pinSessionAction(id, patch.pinned)
              : saveTriageNoteAction(id, patch.note ?? ""),
      { settings, states: { ...states, [id]: { ...state, ...patch } } },
      patch.reviewedAt
        ? "Session reviewed."
        : patch.snoozedUntil
          ? "Snoozed for one hour."
          : "Changes saved.",
    );
  }
  async function generate(q?: string, mode: "create" | "rebuild" = "create") {
    if (demo) return;
    toggle(false);
    notify("");
    setBuilding(true);
    const id = ++request.current;
    try {
      const result = q
        ? await generateBoardAction(q)
        : await createMorningBriefAction(mode);
      if (id !== request.current) return;
      if (!result.ok) {
        notify(result.error);
        return;
      }
      setBoard(
        "id" in result ? { id: result.id } : { response: result.response },
      );
      bump((v) => v + 1);
      go("board");
      setQuestion("");
    } catch (e) {
      if (id === request.current)
        notify(e instanceof Error ? e.message : "Could not build this view.");
    } finally {
      if (id === request.current) setBuilding(false);
    }
  }
  function ask(q: string) {
    if (!q.trim()) return;
    const match = routeQuestion(q);
    const handoff = handoffRequest(q);
    if (
      !demo &&
      !handoff &&
      !match
    ) {
      void generate(q);
      return;
    }
    if (!match) {
      notify(
        "Sandbox supports reviews, sessions, token usage, agent comparisons and budget settings. Try a suggestion below.",
      );
      return;
    }
    const provider = providers.find((p) =>
      (handoff?.source ?? q.toLowerCase()).includes(p.split("-")[0]),
    );
    go(match.view, provider);
    setHandoffMode(!!handoff);
    setDestination(handoff?.target);
    setQuestion("");
    if (match.amount) setDraft(match.amount);
  }
  const visible = sessions
    .filter(
      (s) =>
        (scope !== "24h" || (!!s.startedAt && Date.parse(s.startedAt) > now - 86_400_000)) &&
        (!filter.provider || s.provider === filter.provider) &&
        (!filter.search ||
          [s.title, s.model, s.provider, s.cwd]
            .join(" ")
            .toLowerCase()
            .includes(filter.search.toLowerCase())),
    )
    .sort((a, b) =>
      view === "spend"
        ? tokens(b) - tokens(a)
        : (b.lastActivityAt ?? "").localeCompare(a.lastActivityAt ?? ""),
    );
  function inspect(id: string, initial: SessionTab = "Overview") {
    const session = sessions.find((entry) => entry.id === id);
    if (!session) {
      notify("This session is not in the current snapshot. Refresh the fleet and try again.");
      return;
    }
    setInspectedEvidence(reviewEvidence(session));
    notify("");
    setTab(initial);
    open(id);
  }
  function row(item: TriageItem) {
    const id = item.sessionId;
    return (
      <div className="task" key={item.id}>
        <span className={"signal " + item.severity} />
        <button
          className="subject"
          onClick={() =>
            id ? inspect(id) : go(item.agentId ? "agents" : "spend")
          }
        >
          <strong>{item.title}</strong>
          <small>
            {item.provider && name(item.provider) + " · "}
            {item.reasons.at(-1)?.title}
          </small>
        </button>
        {id && states[id]?.pinned && <Pin />}
        <span className="usage">
          {item.tokens ? fmt(item.tokens) + " tokens" : item.severity}
        </span>
        <button
          className="outline"
          onClick={() =>
            id ? inspect(id) : go(item.agentId ? "agents" : "spend")
          }
        >
          {id ? "Review" : "Inspect"}
          <ChevronRight />
        </button>
      </div>
    );
  }
  function distribution() {
    return (
      <section className="box breakdown">
        <div className="line">
          <h2>Token split</h2>
          <button aria-label="Explore token usage" onClick={() => go("spend")}>
            <ArrowUpRight />
          </button>
        </div>
        <small>Across {sessions.length} recent sessions</small>
        <div className="segments">
          {totals.map((t, i) => (
            <i
              key={t.provider}
              style={{ flex: t.total, background: colors[i % colors.length] }}
            />
          ))}
        </div>
        {totals.map((t, i) => (
          <button key={t.provider} onClick={() => go("spend", t.provider)}>
            <i style={{ background: colors[i % colors.length] }} />
            {name(t.provider)}
            <b>{fmt(t.total)}</b>
            <small>{sum ? Math.round((t.total * 100) / sum) : 0}%</small>
          </button>
        ))}
      </section>
    );
  }
  const budget = settings.dailyTokenBudget;
  const brief = view === "brief";
  const focusedTool = view === "collision" || view === "decisions" || view === "overnight" || view === "reserve";
  return (
    <div className={dark ? "workspace night" : "workspace"}>
      {menu && (
        <button
          className="scrim"
          aria-label="Close menu"
          onClick={() => toggle(false)}
        />
      )}
      <aside className={menu ? "nav expanded" : "nav"}>
        <button className="brand" onClick={() => go("brief")}>
          <FleetMark size={37} />
          Agent Fleet
        </button>
        <div className="caption">Workspace</div>
        {views.map((v) => {
          const Icon = icons[v];
          return (
            <button
              key={v}
              aria-current={view === v ? "page" : undefined}
              onClick={() => go(v)}
            >
              <Icon />
              {labels[v]}
              {v === "inbox" && <b>{triage.items.length}</b>}
            </button>
          );
        })}
        {!demo && (
          <ViewsRail
            key={revision}
            activeId={view === "board" ? board?.id : undefined}
            building={building}
            onSelect={(id) => {
              setBoard({ id });
              go("board");
            }}
            onBuild={() => void generate()}
            onRebuild={() => void generate(undefined, "rebuild")}
          />
        )}
        <div className="foot">
          {demo ? (
            <>
              <small>Sample data · changes saved in this browser</small>
              <button
                onClick={() => {
                  if (confirm("Reset sample reviews, notes, settings, saved board, split plans, decision cards and budget plans in this browser? Private workspace data and your theme will stay unchanged.")) {
                    go("brief");
                    persist(null);
                    setQuestion("");
                    setDay(1);
                    setSampleSaved(false);
                    try {
                      ["agent-fleet-sample-board", "agent-fleet-collision-splits-v1:demo", decisionStorageKey(true), "agent-fleet-budget-plan:demo"].forEach((item) => localStorage.removeItem(item));
                      notify("Sandbox reset to day one.");
                    } catch { notify("Sandbox reset for this visit only. Browser storage is unavailable."); }
                  }
                }}
              >
                <RotateCcw />
                Reset sandbox
              </button>
            </>
          ) : (
            <>
              <a href="/chat">
                <MessageSquare />
                Full chat
                <ArrowUpRight />
              </a>
              <Link href="/?demo=1" prefetch={false}>
                <Layers3 />
                Try sandbox
              </Link>
            </>
          )}
        </div>
      </aside>
      <main>
        <header>
          <button
            className="hamburger"
            onClick={() => toggle(true)}
            aria-label="Open navigation"
          >
            <Menu />
          </button>
          <span>Workspace</span>
          <ChevronRight />
          <strong>{labels[view]}</strong>
          <button
            className="theme-switch"
            aria-label={dark ? "Light mode" : "Dark mode"}
            onClick={() => {
              setDark((value) => {
                const next = !value;
                try {
                  localStorage.setItem(
                    "agent-fleet-theme",
                    next ? "dark" : "light",
                  );
                } catch {
                  // Theme persistence is best-effort.
                }
                return next;
              });
            }}
          >
            {dark ? <Sun /> : <Moon />}
          </button>
          <button
            className="status"
            title="Refresh fleet"
            onClick={refresh}
            disabled={refreshing}
          >
            <i />
            {demo ? "Sandbox" : refreshing ? "Refreshing" : syncDelayed && lastSync ? "Sync delayed" : syncLabel}
            <RefreshCw />
          </button>
        </header>
        <div className="desk">
          {brief ? (
            <div className="dawn">
              <div className="caption">
                <Sunrise />
                Morning brief
              </div>
              <h1>While you were away</h1>
              <p>
                {recent.length} {recent.length === 1 ? "session" : "sessions"}{" "}
                active{" "}
                {since ? "since your last visit" : "in the last 24 hours"} ·{" "}
                {triage.items.length} to review
              </p>
            </div>
          ) : (
            <h1>{labels[view]}</h1>
          )}
          {brief && <ReviewHero item={triage.items[0]} pendingCount={triage.items.length}
            onReview={() => { const item = triage.items[0]; if (item?.sessionId) inspect(item.sessionId); else go(item?.agentId ? "agents" : "spend", item?.provider); }} />}
          {demo && brief && <section className="box" aria-label="Sample replay controls">
            <div className="line"><strong>Sample replay: Day {day} of 2</strong>
              <button className="outline" onClick={() => { setDay(day === 1 ? 2 : 1); go("brief"); }}>{day === 1 ? "Advance to tomorrow" : "Back to day one"}</button>
              <button className="outline" onClick={() => go("board")}>{sampleSaved ? "Open saved sample board" : "Open sample board"}</button>
            </div><small>These are example sessions. Real agents are not contacted.</small>
          </section>}
          {demo && brief && shipCheckReplay && <ShipCheckReplay />}
          {brief && <section className="box" aria-label="Plan the next shift">
            <h2>Plan the next shift</h2>
            <div className="fleet-tool-grid">
              <button className="outline" onClick={() => go("collision")}><GitCompareArrows /> <span><strong>Collision Radar</strong><small>Check for two agents in one workspace.</small></span></button>
              <button className="outline" onClick={() => go("overnight")}><History /> <span><strong>Overnight Replay</strong><small>Scrub recorded activity.</small></span></button>
              <button className="outline" onClick={() => go("decisions")}><NotebookPen /> <span><strong>Decision Cards</strong><small>Keep the reasons behind your choices.</small></span></button>
              <button className="outline" onClick={() => go("reserve")}><Gauge /> <span><strong>Budget Reserve</strong><small>Set tokens aside for the next pass.</small></span></button>
            </div>
          </section>}
          {!focusedTool && <form
            className="ask"
            onSubmit={(e) => {
              e.preventDefault();
              ask(question);
            }}
          >
            <Sparkles />
            <input
              ref={bar}
              aria-label="Ask your fleet"
              maxLength={500}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                demo
                  ? "Ask about sessions, spend or reviews…"
                  : "Ask your fleet or describe a board to save…"
              }
            />
            <kbd>/</kbd>
            <button
              aria-label={!demo && question.trim() && !routeQuestion(question) && !handoffRequest(question) ? "Build and save a board" : "Submit question"}
              disabled={!question.trim() || building}
            >
              <ArrowUp />
            </button>
          </form>}
          {brief && (
            <div className="quick">
              {suggestions.map((q) => (
                <button key={q} onClick={() => ask(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}
          {building && (
            <div className="line notice" role="status">
              Building and saving your live board…
              <button
                onClick={() => {
                  request.current++;
                  setBuilding(false);
                }}
              >
                Dismiss
              </button>
            </div>
          )}
          {message && (
            <div className="notice" role="status">
              {message}
            </div>
          )}

          {brief && (
            <div className="metrics box">
              {[
                {
                  title: "Needs review",
                  value: triage.items.length,
                  Icon: Inbox,
                  to: "inbox",
                },
                {
                  title: "Tokens today",
                  value: fmt(todayTokens),
                  Icon: Coins,
                  to: "spend",
                },
                {
                  title: "Recently synced agents",
                  value: agents.filter((a) => a.status === "running").length,
                  Icon: Activity,
                  to: "agents",
                },
                {
                  title: cost === null ? "Sessions · 24h" : "Est. cost today",
                  value:
                    cost === null
                      ? sessions.filter(
                          (s) =>
                            s.startedAt &&
                            Date.parse(s.startedAt) > now - 86400000,
                        ).length
                      : formatUsd(cost),
                  Icon: Clock3,
                  to: cost === null ? "sessions" : "spend",
                },
              ].map(({ title, value, Icon, to }, i) => (
                <button key={title} onClick={() => go(to as View, undefined, i === 1 ? "today-tokens" : i === 2 ? "recently-synced" : i === 3 ? (cost === null ? "24h" : "today-cost") : undefined)}>
                  <span>
                    <Icon />
                    {title}
                  </span>
                  <strong>{value}</strong>
                </button>
              ))}
            </div>
          )}
          {(brief || view === "inbox") && (
            <div className={brief ? "columns" : ""}>
              <div>
                <section className="box">
                  <div className="line">
                    <h2>Needs attention</h2>
                    {brief && (
                      <button onClick={() => go("inbox")}>
                        View all <ArrowRight />
                      </button>
                    )}
                  </div>
                  {triage.items.slice(0, brief ? 5 : undefined).map(row)}
                  {!triage.items.length && (
                    <p className="empty">
                      <Check /> All caught up. No outstanding reviews.
                    </p>
                  )}
                </section>
                {!!triage.pinned.length && (
                  <section className="box">
                    <h2>Pinned</h2>
                    {triage.pinned.map(row)}
                  </section>
                )}
              </div>
              {brief && (
                <div>
                  {distribution()}
                  <section className="box budget">
                    <div className="line">
                      <h2>Daily budget</h2>
                      <button onClick={() => go("settings")}>
                        {budget ? "Edit" : "Set budget"}
                      </button>
                    </div>
                    {budget ? (
                      <>
                        <p>
                          {fmt(todayTokens)} of {fmt(budget)} tokens
                        </p>
                        <progress value={todayTokens} max={budget} />
                      </>
                    ) : (
                      <small>Set a token threshold for review alerts.</small>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}
          {view === "agents" && (
            <section className="box">
              <h2>Usage by agent provider</h2>
              <small>
                Across {sessions.length} recent sessions · select a provider to
                explore
              </small>
              {totals.filter((t) => scope !== "recently-synced" || agents.some((a) => a.provider === t.provider && a.status === "running")).map((t) => (
                <button
                  className="agent-row"
                  key={t.provider}
                  onClick={() => go("sessions", t.provider)}
                >
                  <strong>
                    {name(t.provider)}
                    <small>
                      {agents
                        .filter((a) => a.provider === t.provider)
                        .map((a) => a.status === "running" ? "Synced recently" : a.status === "idle" ? "Sync delayed" : "No recent sync")
                        .join(", ")}
                    </small>
                  </strong>
                  <span>{t.rows.length} sessions</span>
                  <span>{t.calls} calls</span>
                  <span>{fmt(t.total)} tokens</span>
                  <span>{formatUsd(t.cost)} est.</span>
                  <ChevronRight />
                </button>
              ))}
            </section>
          )}
          {view === "spend" && (scope === "today-tokens" || scope === "today-cost") && (
            <section className="box">
              <h2>{scope === "today-cost" ? "Estimated cost today" : "Tokens today"}</h2>
              <p className="line"><strong>{scope === "today-cost" ? formatUsd(cost) : fmt(todayTokens)}</strong><button className="outline" onClick={() => go("spend")}>Explore session totals</button></p>
              {dailyUsage?.map((row) => <div className="line" key={row.provider}><span>{name(row.provider)}</span><strong>{scope === "today-cost" ? formatUsd(row.costUsd) : fmt(row.tokens)}</strong></div>)}
              <small>Daily usage cannot be assigned exactly to individual sessions. Session totals are separate.</small>
            </section>
          )}
          {(view === "sessions" || (view === "spend" && !scope)) && (
            <>
              {view === "spend" && (
                <div className="columns">
                  <section className="box">
                    <h2>Largest session</h2>
                    {visible[0] ? (
                      <>
                        <TokenSummary s={visible[0]} sessions={sessions} />
                        <button
                          className="outline"
                          onClick={() => inspect(visible[0].id, "Token report")}
                        >
                          Investigate <ArrowRight />
                        </button>
                      </>
                    ) : (
                      <p>No matching sessions</p>
                    )}
                  </section>
                  {distribution()}
                </div>
              )}
              <section className="box">
                <div className="line">
                  <h2>
                    {view === "spend"
                      ? "Most tokens first"
                      : handoffMode
                        ? "Choose a session to hand off"
                        : scope === "24h" ? "Sessions started in the last 24 hours" : "Recent activity"}
                  </h2>
                  <select
                    aria-label="Filter by agent"
                    value={filter.provider ?? ""}
                    onChange={(e) =>
                      filterBy({ ...filter, provider: e.target.value })
                    }
                  >
                    <option value="">All agents</option>
                    {providers.map((p) => (
                      <option key={p} value={p}>
                        {name(p)}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  className="search"
                  aria-label="Find sessions"
                  value={filter.search ?? ""}
                  placeholder="Filter by task, model or directory…"
                  onChange={(e) =>
                    filterBy({ ...filter, search: e.target.value })
                  }
                />
                {visible.map((s) => (
                  <button
                    key={s.id}
                    className="task"
                    onClick={() =>
                      inspect(
                        s.id,
                        view === "spend"
                          ? "Token report"
                          : handoffMode
                            ? "Handoff"
                            : "Overview",
                      )
                    }
                  >
                    <span className="subject">
                      <strong>{s.title}</strong>
                      <small>
                        {name(s.provider)} · {s.status === "running" ? "Recent activity" : s.status === "idle" ? "Quiet" : "No recent activity"} · {s.startedLabel}
                        {states[s.id]?.pinned ? " · Pinned" : ""}
                        {isSessionReviewed(s, reviewStates[s.id])
                          ? " · Reviewed"
                          : ""}
                        {Date.parse(states[s.id]?.snoozedUntil ?? "") > now
                          ? " · Snoozed"
                          : ""}
                      </small>
                    </span>
                    <span>{fmt(tokens(s))} tokens</span>
                    <span className="usage">{formatUsd(price(s))}</span>
                    <ChevronRight />
                  </button>
                ))}
                {!visible.length && <p>No matching sessions.</p>}
                <small>
                  Costs are estimates. A dash means pricing is unavailable.
                </small>
              </section>
            </>
          )}
          {view === "collision" && <CollisionRadar sessions={sessions} demo={demo} now={now} />}
          {view === "decisions" && <DecisionCards key={decisionSession?.id ?? "all"} sessions={sessions} selectedSession={decisionSession} demo={demo} />}
          {view === "overnight" && <OvernightReplay sessions={sessions} demo={demo} now={now} onInspect={inspect} />}
          {view === "reserve" && <BudgetReserve todayTokens={demo || dailyUsage?.length ? todayTokens : null} dailyBudget={budget} demo={demo} busy={busy}
            onSaveBudget={(limit) => { const patch = { dailyTokenBudget: limit }; void save(() => updateSettingsAction(patch), { settings: { ...settings, ...patch }, states }, "Monitoring limit saved. Agents will not be stopped."); }} />}
          {view === "settings" && (
            <form
              key={String(draft)}
              className="box preferences"
              onSubmit={(e) => {
                e.preventDefault();
                const data = new FormData(e.currentTarget);
                const patch = {
                  dailyTokenBudget: Number(data.get("budget")) || null,
                  quietMinutes: Number(data.get("quiet")),
                  sessionTokenThreshold: Number(data.get("threshold")),
                };
                void save(
                  () => updateSettingsAction(patch),
                  { settings: { ...settings, ...patch }, states },
                  "Monitoring preferences saved.",
                );
              }}
            >
              <h2>Review inbox alerts</h2>
              <p>
                Flag unusual sessions and warn when daily usage reaches 80% of
                your budget. Alerts do not stop running agents.
              </p>
              <label>
                Daily token budget
                <input
                  name="budget"
                  type="number"
                  min="1"
                  placeholder="No budget"
                  defaultValue={draft ?? budget ?? ""}
                />
              </label>
              <label>
                Session outlier floor in tokens
                <input
                  name="threshold"
                  type="number"
                  min="1"
                  required
                  defaultValue={settings.sessionTokenThreshold}
                />
              </label>
              <label>
                Quiet session threshold in minutes
                <input
                  name="quiet"
                  type="number"
                  min="1"
                  max="120"
                  required
                  defaultValue={settings.quietMinutes}
                />
              </label>
              <button className="primary" disabled={busy}>
                Save alerts
              </button>
            </form>
          )}
          {view === "board" && demo && <>
            <div className="line"><span>Sample replay: Day {day} of 2</span>
              <button className="outline" onClick={() => setDay(day === 1 ? 2 : 1)}>{day === 1 ? "Advance to tomorrow" : "Back to day one"}</button>
              <button className="outline" onClick={() => { try { localStorage.setItem("agent-fleet-sample-board", sampleSaved ? "" : "saved"); setSampleSaved(!sampleSaved); notify(sampleSaved ? "Board removed from saved views." : "Sample board saved in this browser."); } catch { notify("Could not save the sample board in this browser."); } }}>{sampleSaved ? "Unsave sample board" : "Save sample board"}</button>
            </div><DemoReplayBoard sessions={sessions} day={day} onOpenSession={inspect} />
          </>}
          {view === "board" && !demo && (
            <FleetActionProvider
              mode="live"
              filter={filter}
              onAsk={ask}
              onShowInBoard={({ provider, search }) => go("sessions", provider, undefined, search)}
              onRefresh={refresh}
              onOpenSession={inspect}
              onError={notify}
            >
              <FleetCanvas artifact={board} refreshKey={revision} />
            </FleetActionProvider>
          )}
          {selected && (
            <SessionDialog
              key={selected.id}
              s={selected}
              sessions={sessions}
              initialTab={tab}
              destination={handoffMode ? destination : undefined}
              state={states[selected.id]}
              item={all.find((i) => i.sessionId === selected.id)}
              close={() => open(null)}
              change={(patch) => change(selected.id, patch)}
              busy={busy}
              error={message}
              openDecisionCards={selected.cwd ? () => { go("decisions"); setDecisionSession(selected); } : undefined}
              changedSinceOpen={!!inspectedEvidence && !matchesReviewEvidence(inspectedEvidence, reviewEvidence(selected))}
              inspectLatest={() => { setInspectedEvidence(reviewEvidence(selected)); notify(""); bump((n) => n + 1); }}
            />
          )}
        </div>
      </main>
    </div>
  );
}
const colors = ["#6558db", "#f48a59", "#37ae9a", "#ebbd4c", "#568dd9"];
