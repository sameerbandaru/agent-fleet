type BoardAction =
  | { kind: "session"; id: string }
  | { kind: "provider"; id: string }
  | { kind: "prompt"; text: string };

export function resolveBoardAction(action: {
  label: string;
  sessionId?: string;
  provider?: string;
  prompt?: string;
}): BoardAction | null {
  const sessionId = action.sessionId?.trim();
  const provider = action.provider?.trim();
  const prompt = action.prompt?.trim();
  if (!action.label.trim() || [sessionId, provider, prompt].filter(Boolean).length !== 1) return null;
  if (sessionId) return { kind: "session", id: sessionId };
  if (provider) return { kind: "provider", id: provider };
  if (prompt) return { kind: "prompt", text: prompt };
  return null;
}
