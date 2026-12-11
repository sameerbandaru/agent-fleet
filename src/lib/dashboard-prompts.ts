export const MORNING_BRIEF_PROMPT = `Build the Morning Brief board for my coding-agent fleet.
Use get_triage_queue for the headline, subhead, stats, and triage queue.
Use get_agent_breakdown with windowHours 24 for the agent lanes.
Use get_spend_series with windowDays 7 and groupBy "day" for the usage chart.
Layout: FleetBrief at the top, TriageQueue with q.items, a Grid of AgentPulse cards, then SpendChart.
If get_triage_queue returns pinned items, show a second TriageQueue titled "Pinned".
Use the mode, headline, subhead, and stats exactly as returned. Refresh every 60 seconds.`;