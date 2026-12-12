"use client";

import { useEffect, useRef, useState } from "react";
import {
  AgentInterface,
  fetchLLM,
  langGraphAdapter,
  langGraphMessageFormat,
  ModelSwitcher,
  ThemeProvider,
  useOpenuiCloudStorage,
  useThemeModePreference,
  useThread,
  WelcomeMascot,
} from "@openuidev/react-ui";
import { OpenUICloudProvider } from "@openuidev/react-ui/cloud";
import { defineLiveArtifactRenderer } from "@openuidev/react-ui/cloud/agent-interface";
import { OpenUIWordmark } from "@/components/openui-wordmark";
import { usePersistedModel } from "@/hooks/use-persisted-model";
import { library } from "@/lib/library";
import { MODEL_OPTIONS } from "@/lib/models";
import { OPENUI_LOGO, STARTERS } from "@/lib/starters";

export interface DashboardArtifactRef {
  id?: string;
  response?: string;
}

interface AgentChatProps {
  variant?: "full" | "panel";
  onOpenDashboard?: (ref: DashboardArtifactRef) => void;
  pendingPrompt?: string | null;
  onPendingPromptConsumed?: () => void;
}

type DashboardRenderer = ReturnType<typeof defineLiveArtifactRenderer>;
type PreviewProps = Parameters<DashboardRenderer["preview"]>[0];
type PreviewControls = Parameters<DashboardRenderer["preview"]>[1];

function DashboardPreviewBridge({
  base,
  props,
  controls,
  onOpen,
}: {
  base: DashboardRenderer;
  props: PreviewProps;
  controls: PreviewControls;
  onOpen: (ref: DashboardArtifactRef) => void;
}) {
  const ref: DashboardArtifactRef | null = props.id
    ? { id: props.id }
    : props.response
      ? { response: props.response }
      : null;
  const key = ref?.id ?? ref?.response ?? "";
  useEffect(() => {
    if (ref) onOpen(ref);
    // The ref is derived from key; onOpen is stable through a ref in the parent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return <>{base.preview(props, controls)}</>;
}

function ChatBridge({
  prompt,
  onConsumed,
}: {
  prompt?: string | null;
  onConsumed?: () => void;
}) {
  const { processMessage } = useThread();
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (prompt && prompt !== last.current) {
      last.current = prompt;
      void processMessage({ role: "user", content: prompt });
      onConsumed?.();
    }
  }, [prompt, processMessage, onConsumed]);
  return null;
}

export default function AgentChat({
  variant = "full",
  onOpenDashboard,
  pendingPrompt,
  onPendingPromptConsumed,
}: AgentChatProps) {
  const { setPreference, mode } = useThemeModePreference();
  const [selectedModel, setSelectedModel] = usePersistedModel();
  const onOpenRef = useRef(onOpenDashboard);
  useEffect(() => {
    onOpenRef.current = onOpenDashboard;
  }, [onOpenDashboard]);

  const llm = fetchLLM({
    url: "/api/chat",
    streamAdapter: langGraphAdapter(),
    messageFormat: langGraphMessageFormat,
    body: { model: selectedModel },
  });

  const storage = useOpenuiCloudStorage({
    token: "/api/frontend-token",
    apiBaseUrl: "https://api.thesys.dev",
    features: { artifact: true },
  });

  const [renderers] = useState<DashboardRenderer[]>(() => {
    const base = defineLiveArtifactRenderer({
      library,
      interpreter: { url: "/api/interpreter" },
      label: "Fleet board",
    });
    return [
      {
        ...base,
        preview: (props, controls) => (
          <DashboardPreviewBridge
            base={base}
            props={props}
            controls={controls}
            onOpen={(ref) => onOpenRef.current?.(ref)}
          />
        ),
      },
    ];
  });

  const modelSwitcher = (
    <ModelSwitcher models={MODEL_OPTIONS} value={selectedModel} onValueChange={setSelectedModel} />
  );

  return (
    <ThemeProvider mode={mode}>
      <OpenUICloudProvider token="/api/frontend-token">
        <AgentInterface
          storage={storage}
          llm={llm}
          componentLibrary={library}
          artifactRenderers={renderers}
          logoUrl={OPENUI_LOGO}
          theme={{ mode }}
        >
          {variant === "full" ? (
            <>
              <AgentInterface.SidebarHeader agentName={<OpenUIWordmark mode={mode} />} />
              <AgentInterface.SidebarFooter>
                <AgentInterface.ThemeModeToggle mode={mode} onModeChange={setPreference} />
              </AgentInterface.SidebarFooter>
            </>
          ) : null}
          <AgentInterface.MobileHeader
            agentName={variant === "panel" ? "Fleet assistant" : ""}
            logo={variant === "panel" ? undefined : modelSwitcher}
          />
          <AgentInterface.ThreadHeader
            showChatTitle={false}
            start={
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {variant === "panel" ? null : modelSwitcher}
                <ChatBridge prompt={pendingPrompt} onConsumed={onPendingPromptConsumed} />
              </div>
            }
          />
          <AgentInterface.Welcome
            image={variant === "panel" ? undefined : <WelcomeMascot />}
            title={variant === "panel" ? "Ask your fleet" : "What needs you today?"}
            description={
              variant === "panel"
                ? "Triage, spend, sessions. Your answer becomes the board."
                : "Ask about your coding agents and get a live board back — triage, spend, sessions, and comparisons built from real fleet data."
            }
            starterVariant={variant === "panel" ? "short" : "card"}
            starters={STARTERS}
            glowAnimation={variant === "full"}
          />
        </AgentInterface>
      </OpenUICloudProvider>
    </ThemeProvider>
  );
}