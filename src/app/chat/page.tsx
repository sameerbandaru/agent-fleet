import "@openuidev/react-ui/styles/index.css";

import AgentChat from "@/components/agent-chat";

export const dynamic = "force-dynamic";

export default function ChatPage() {
  return (
    <div style={{ height: "100dvh" }}>
      <AgentChat variant="full" />
    </div>
  );
}