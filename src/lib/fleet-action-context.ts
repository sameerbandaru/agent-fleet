"use client";

import { createContext, useContext } from "react";

export interface FleetActionHandlers {
  openSession?: (id: string) => void;
  reviewSession?: (id: string) => Promise<void>;
  snoozeSession?: (id: string, minutes: number) => Promise<void>;
  pinSession?: (id: string, pinned: boolean) => Promise<void>;
  ask?: (prompt: string) => void;
  showInBoard?: (filter: { provider?: string; search?: string }) => void;
  refresh?: () => void;
  filter?: { provider?: string; search?: string };
  mode?: "live" | "demo";
}

export const FleetActionContext = createContext<FleetActionHandlers | null>(null);
export const useFleetActions = () => useContext(FleetActionContext);