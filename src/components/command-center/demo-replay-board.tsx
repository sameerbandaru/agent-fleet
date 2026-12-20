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
  const program = demoReplayBoard(sessions, day);
  return (
    <section aria-label="Sample token board" className="fleet-canvas">
      <p>Sample OpenUI board. The same layout shows the selected replay day&apos;s data.</p>
      <FleetActionContext.Provider value={{ mode: "demo", openSession: onOpenSession }}>
        <Renderer response={program} library={library} />
      </FleetActionContext.Provider>
      <details className="openui-program">
        <summary>OpenUI program · {program.split("\n").length} statements</summary>
        <pre>{program}</pre>
        <small>Rendered live by @openuidev/react-lang from this OpenUI Lang program.</small>
      </details>
    </section>
  );
}
