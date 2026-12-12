import { redirect } from "next/navigation";
import AgentChat from "@/components/agent-chat";
import { isDemoMode } from "@/lib/env";

export const dynamic = "force-dynamic";

export default function ChatPage() {
  if (isDemoMode()) redirect("/?demo=1");
  return (
    <div style={{ height: "100dvh" }}>
      <AgentChat variant="full" />
    </div>
  );
}
