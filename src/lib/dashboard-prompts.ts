export const MORNING_BRIEF_PROMPT = `Build the Morning Brief board for my coding-agent fleet.
Use get_triage_queue for the headline, subhead, stats, and triage queue.
Use get_agent_breakdown with windowHours 24 for the agent lanes.
Use get_spend_series with windowDays 7 and groupBy "day" for the usage chart.
Use get_session_table with limit 5 for a compact "Recent sessions" table.
Use get_budget_status for a budget gauge.
Layout: FleetBrief at the top; the since-last-visit callout when present; TriageQueue with q.items; a second TriageQueue titled "Pinned" when q.pinned has items; a Grid of AgentPulse cards; a Grid with SpendChart and BudgetGauge; then SessionTable titled "Recent sessions".
Use the mode, headline, subhead, and stats exactly as returned. Refresh every 60 seconds.`;