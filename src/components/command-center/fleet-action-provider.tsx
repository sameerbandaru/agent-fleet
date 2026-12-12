"use client";

import { useCallback, useMemo, useState, type ReactNode } from "react";
import {
  markReviewedAction,
  pinSessionAction,
  snoozeSessionAction,
} from "@/app/actions/triage";
import { FleetActionContext } from "@/lib/fleet-action-context";

export function FleetActionProvider({
  mode,
  filter,
  onAsk,
  onShowInBoard,
  onRefresh,
  onOpenSession,
  onError,
  children,
}: {
  mode: "live" | "demo";
  filter: { provider?: string; search?: string };
  onAsk: (prompt: string) => void;
  onShowInBoard: (filter: { provider?: string; search?: string }) => void;
  onRefresh: () => void;
  onOpenSession: (id: string) => void;
  onError: (message: string) => void;
  children: ReactNode;
}) {
  const [pending, setPending] = useState(false);

  const run = useCallback(
    async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
      setPending(true);
      const result = await fn();
      setPending(false);
      if (!result.ok) onError(result.error ?? "Action failed");
      else onRefresh();
    },
    [onError, onRefresh],
  );

  const value = useMemo(
    () => ({
      mode,
      filter,
      openSession: onOpenSession,
      ask: onAsk,
      showInBoard: onShowInBoard,
      refresh: onRefresh,
      reviewSession: async (id: string) => {
        await run(() => markReviewedAction(id));
      },
      snoozeSession: async (id: string, minutes: number) => {
        await run(() => snoozeSessionAction(id, minutes));
      },
      pinSession: async (id: string, pinned: boolean) => {
        await run(() => pinSessionAction(id, pinned));
      },
    }),
    [mode, filter, onOpenSession, onAsk, onShowInBoard, onRefresh, run],
  );

  return (
    <FleetActionContext.Provider value={value}>
      {children}
      {pending ? <div className="fleet-action-pending">Saving…</div> : null}
    </FleetActionContext.Provider>
  );
}