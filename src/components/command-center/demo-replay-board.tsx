"use client";

import { Renderer } from "@openuidev/react-lang";
import { demoReplayBoard, type ReplayDay } from "@/lib/demo-replay";
import { FleetActionContext } from "@/lib/fleet-action-context";
import type { FleetSession } from "@/lib/fleet-data";
import { library } from "@/lib/library";

export function DemoReplayBoard({
  sessions,
  day,
  onOpenSession,
}: {
  sessions: FleetSession[];
  day: ReplayDay;
  onOpenSession: (id: string) => void;
}) {
  return (
    <section aria-label="Sample token board" className="fleet-canvas">
      <p>Sample OpenUI board. The same layout shows the selected replay day’s data.</p>
      <FleetActionContext.Provider value={{ mode: "demo", openSession: onOpenSession }}>
        <Renderer response={demoReplayBoard(sessions, day)} library={library} />
      </FleetActionContext.Provider>
    </section>
  );
}
