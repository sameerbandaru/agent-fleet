"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import {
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
  const inFlight = useRef(false);

  const run = useCallback(
    async (fn: () => Promise<{ ok: boolean; error?: string }>) => {
      if (mode === "demo" || inFlight.current) return;
      inFlight.current = true;
      setPending(true);
      try {
        const result = await fn();
        if (!result.ok) onError(result.error ?? "Could not save the change.");
        else onRefresh();
      } catch {
        onError("Could not confirm the change. Refresh and check before trying again.");
      } finally {
        inFlight.current = false;
        setPending(false);
      }
    },
    [mode, onError, onRefresh],
  );

  const value = useMemo(
    () => ({
      mode,
      pending,
      filter,
      openSession: onOpenSession,
      ask: onAsk,
      showInBoard: onShowInBoard,
      refresh: onRefresh,
      snoozeSession: async (id: string, minutes: number) => {
        await run(() => snoozeSessionAction(id, minutes));
      },
      pinSession: async (id: string, pinned: boolean) => {
        await run(() => pinSessionAction(id, pinned));
      },
    }),
    [mode, pending, filter, onOpenSession, onAsk, onShowInBoard, onRefresh, run],
  );

  return (
    <FleetActionContext.Provider value={value}>
      {children}
      {pending ? <div className="fleet-action-pending">Saving…</div> : null}
    </FleetActionContext.Provider>
  );
}