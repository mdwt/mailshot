"use client";

import * as React from "react";
import Link from "next/link";
import { AssistantChatTransport, useChatRuntime } from "@assistant-ui/ai-sdk";
import {
  AssistantRuntimeProvider,
  AuiIf,
  ComposerPrimitive,
  ErrorPrimitive,
  MessagePrimitive,
  ThreadPrimitive,
  useAui,
  type TextMessagePartProps,
  type ToolCallMessagePartProps,
} from "@assistant-ui/react";
import {
  AlertCircle,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  Cpu,
  Loader2,
  Mail,
  RotateCcw,
  Settings,
  Square,
} from "lucide-react";
import { toast } from "sonner";
import type { Spec } from "@json-render/core";
import type { AiProviderSummary } from "@mailshot/ai";
import type { EmailBrandTheme } from "@mailshot/shared";
import type {
  StudioAiSelection,
  UpdateEmailSpecToolArgs,
  UpdateEmailSpecToolResult,
} from "./types";
import {
  Badge,
  Button,
  InfoTooltip,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui";
import { studioFetch, toFriendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";

const PROMPT_STARTERS = [
  "Draft a 3-step onboarding welcome email",
  "Build a product launch email with a bento grid and KPI stats",
  "Write a founder letter with a pull quote and checklist",
  "Create a trial-expiring offer with code SAVE25",
] as const;

export interface PendingPrompt {
  id: number;
  text: string;
}

export interface StudioChatProps {
  currentSpec: Spec | null;
  currentSubject: string;
  theme: EmailBrandTheme;
  aiSelection: StudioAiSelection;
  onAiSelectionChange: (next: StudioAiSelection) => void;
  providers: AiProviderSummary[];
  pendingPrompt: PendingPrompt | null;
  onPendingPromptConsumed: () => void;
  onApplyEmailUpdate: (update: UpdateEmailSpecToolResult) => void;
}

interface ApplyContextValue {
  appliedIds: React.MutableRefObject<Set<string>>;
  onApplyEmailUpdate: (update: UpdateEmailSpecToolResult) => void;
}

const EmailToolApplyContext = React.createContext<ApplyContextValue | null>(null);

function parseFriendlyChatError(raw: string): { title: string; message: string; action?: string } {
  try {
    const parsed = JSON.parse(raw) as { title?: string; error?: string; action?: string };
    if (typeof parsed.error === "string" && parsed.error.length > 0) {
      const friendly = toFriendlyError(parsed.error, "generate email updates");
      return {
        title: parsed.title || friendly.title,
        message: friendly.message,
        action: parsed.action || friendly.action,
      };
    }
  } catch {
    // Fall through to toFriendlyError below.
  }
  return toFriendlyError(raw, "generate email updates");
}

function FormattedAssistantText({ text }: TextMessagePartProps) {
  const lines = text.split("\n");
  return (
    <div className="flex flex-col gap-1.5 text-sm leading-relaxed text-content-primary">
      {lines.map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) return null;
        const isBullet = /^[-*•]\s+/.test(trimmed);
        const content = isBullet ? trimmed.replace(/^[-*•]\s+/, "") : trimmed;
        return (
          <p
            key={index}
            className={cn(
              "text-pretty break-words",
              isBullet &&
                "relative pl-3 before:absolute before:left-0 before:content-['•'] before:text-content-tertiary",
            )}
          >
            {content}
          </p>
        );
      })}
    </div>
  );
}

function UpdateEmailSpecToolPart({
  toolCallId,
  args,
  result,
  status,
}: ToolCallMessagePartProps<UpdateEmailSpecToolArgs, UpdateEmailSpecToolResult>) {
  const ctx = React.useContext(EmailToolApplyContext);

  React.useEffect(() => {
    if (!ctx || !result || !result.ok || !result.spec) return;
    if (ctx.appliedIds.current.has(toolCallId)) return;
    ctx.appliedIds.current.add(toolCallId);
    ctx.onApplyEmailUpdate(result);
  }, [ctx, result, toolCallId]);

  const isRunning = status.type === "running";
  const isError = status.type === "incomplete" && status.reason === "error";
  const summary = result?.summary || args?.summary || "Updated email layout";

  if (isRunning) {
    return (
      <div className="my-1.5 flex items-center gap-2 rounded-xl bg-surface-sunken/70 px-3 py-2.5 text-xs text-content-secondary">
        <Loader2
          className="size-3.5 shrink-0 animate-spin text-accent motion-reduce:animate-none"
          aria-hidden="true"
        />
        <span className="truncate">Updating email layout…</span>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="my-1.5 flex items-center gap-2 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
        <span>Couldn&apos;t apply that layout update. Try rephrasing your request.</span>
      </div>
    );
  }

  return (
    <div className="my-1.5 flex items-center justify-between gap-2 rounded-xl bg-surface-sunken/70 px-3 py-2 text-xs">
      <div className="flex min-w-0 items-center gap-2">
        <CheckCircle2 className="size-3.5 shrink-0 text-success" aria-hidden="true" />
        <span className="truncate text-content-primary">
          <span className="font-medium">Updated email layout</span>
          {summary ? ` — ${summary}` : ""}
        </span>
      </div>
      {result?.spec && ctx && (
        <button
          type="button"
          onClick={() => ctx.onApplyEmailUpdate(result)}
          className="shrink-0 cursor-pointer rounded-md bg-surface-raised px-2 py-0.5 text-[0.6875rem] font-medium text-content-secondary shadow-raised hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        >
          Apply
        </button>
      )}
    </div>
  );
}

const ASSISTANT_PART_COMPONENTS = {
  Text: FormattedAssistantText,
  tools: {
    by_name: {
      update_email_spec: UpdateEmailSpecToolPart,
    },
  },
};

function UserMessage() {
  return (
    <MessagePrimitive.Root className="flex justify-end px-4 py-1.5">
      <div className="max-w-[85%] rounded-xl bg-surface-sunken/70 px-3.5 py-2.5 text-sm leading-relaxed text-content-primary break-words">
        <MessagePrimitive.Parts />
      </div>
    </MessagePrimitive.Root>
  );
}

function AssistantMessage() {
  return (
    <MessagePrimitive.Root className="flex flex-col gap-1 px-4 py-2">
      <div className="flex items-center gap-1.5 text-[0.6875rem] font-medium text-content-tertiary">
        <span>Mailshot Studio</span>
      </div>
      <div className="flex flex-col gap-1">
        <MessagePrimitive.Parts components={ASSISTANT_PART_COMPONENTS} />
        <MessagePrimitive.Error>
          <ErrorPrimitive.Root className="mt-1.5 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            <div className="flex flex-col gap-1">
              <ErrorPrimitive.Message className="break-words" />
              <Link href="/settings" className="font-medium underline underline-offset-2">
                Check AI provider settings
              </Link>
            </div>
          </ErrorPrimitive.Root>
        </MessagePrimitive.Error>
      </div>
    </MessagePrimitive.Root>
  );
}

function ThreadBridge({
  pendingPrompt,
  onConsumed,
  resetSignal,
}: {
  pendingPrompt: PendingPrompt | null;
  onConsumed: () => void;
  resetSignal: number;
}) {
  const aui = useAui();
  const lastPromptIdRef = React.useRef<number | null>(null);
  const lastResetRef = React.useRef<number>(resetSignal);

  React.useEffect(() => {
    if (!pendingPrompt || pendingPrompt.id === lastPromptIdRef.current) return;
    lastPromptIdRef.current = pendingPrompt.id;
    aui.thread().append(pendingPrompt.text);
    onConsumed();
  }, [aui, pendingPrompt, onConsumed]);

  React.useEffect(() => {
    if (resetSignal === lastResetRef.current) return;
    lastResetRef.current = resetSignal;
    aui.thread().reset([]);
  }, [aui, resetSignal]);

  return null;
}

export function StudioChat({
  currentSpec,
  currentSubject,
  theme,
  aiSelection,
  onAiSelectionChange,
  providers,
  pendingPrompt,
  onPendingPromptConsumed,
  onApplyEmailUpdate,
}: StudioChatProps) {
  const [providerList, setProviderList] = React.useState<AiProviderSummary[]>(providers);
  const [lastError, setLastError] = React.useState<{
    title: string;
    message: string;
    action?: string;
  } | null>(null);
  const [resetSignal, setResetSignal] = React.useState(0);
  const appliedIdsRef = React.useRef<Set<string>>(new Set());

  const requestStateRef = React.useRef({
    currentSpec,
    currentSubject,
    theme,
    aiConfig: {
      provider: aiSelection.provider,
      model: aiSelection.model,
    },
  });

  React.useEffect(() => {
    requestStateRef.current = {
      currentSpec,
      currentSubject,
      theme,
      aiConfig: {
        provider: aiSelection.provider,
        model: aiSelection.model,
      },
    };
  }, [currentSpec, currentSubject, theme, aiSelection]);

  // Optionally sync provider catalog from /api/settings if present
  React.useEffect(() => {
    let cancelled = false;
    studioFetch<{ providers?: AiProviderSummary[] }>(
      "/api/settings",
      undefined,
      "load AI providers",
    )
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.providers) && data.providers.length > 0) {
          setProviderList(data.providers);
        }
      })
      .catch(() => {
        // Keep server-provided default registry summary.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const transport = React.useMemo(
    () =>
      new AssistantChatTransport({
        api: "/api/studio/chat",
        body: () => ({
          currentSpec: requestStateRef.current.currentSpec,
          currentSubject: requestStateRef.current.currentSubject,
          theme: requestStateRef.current.theme,
          aiConfig: requestStateRef.current.aiConfig,
        }),
      }),
    [],
  );

  const runtime = useChatRuntime({
    transport,
    onError: (err) => {
      const friendly = parseFriendlyChatError(err instanceof Error ? err.message : String(err));
      setLastError(friendly);
      toast.error(friendly.title, {
        description: friendly.action ? `${friendly.message} ${friendly.action}` : friendly.message,
      });
    },
  });

  const activeProvider = providerList.find((p) => p.id === aiSelection.provider) ?? providerList[0];

  const handleProviderChange = (nextProviderId: string) => {
    const provider = providerList.find((p) => p.id === nextProviderId);
    if (!provider) return;
    setLastError(null);
    onAiSelectionChange({
      provider: provider.id,
      model: provider.defaultModel,
      isConfigured: aiSelection.isConfigured,
    });
  };

  const handleModelChange = (nextModel: string) => {
    setLastError(null);
    onAiSelectionChange({
      ...aiSelection,
      model: nextModel,
    });
  };

  const applyContextValue = React.useMemo<ApplyContextValue>(
    () => ({
      appliedIds: appliedIdsRef,
      onApplyEmailUpdate,
    }),
    [onApplyEmailUpdate],
  );

  return (
    <section
      aria-label="AI email design chat"
      className="flex min-h-0 flex-col bg-surface-page lg:hairline-r"
    >
      {/* Chat header: active provider/model switcher + settings + reset */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 hairline-b">
        <Popover>
          <PopoverTrigger asChild>
            <button
              type="button"
              className="inline-flex h-7 max-w-[270px] cursor-pointer items-center gap-1.5 rounded-lg bg-surface-sunken/70 px-2.5 text-xs font-medium text-content-primary transition-[background-color,transform] duration-150 ease-out hover:bg-surface-hover/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.97]"
            >
              <Cpu className="size-3.5 shrink-0 text-content-tertiary" aria-hidden="true" />
              <span className="flex min-w-0 items-baseline gap-1.5">
                <span className="shrink-0">{activeProvider?.label ?? aiSelection.provider}</span>
                <span className="truncate font-normal text-content-secondary">
                  {aiSelection.model}
                </span>
              </span>
              <ChevronDown className="size-3 shrink-0 text-content-tertiary" aria-hidden="true" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 p-3.5">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-content-primary">AI model</p>
                <Badge tone="neutral">Runtime switch</Badge>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="studio-ai-provider"
                  className="text-xs font-medium text-content-secondary"
                >
                  Provider
                </label>
                <Select value={aiSelection.provider} onValueChange={handleProviderChange}>
                  <SelectTrigger id="studio-ai-provider">
                    <SelectValue placeholder="Choose provider" />
                  </SelectTrigger>
                  <SelectContent>
                    {providerList.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="studio-ai-model"
                  className="text-xs font-medium text-content-secondary"
                >
                  Model
                </label>
                {activeProvider && activeProvider.models.length > 0 ? (
                  <Select value={aiSelection.model} onValueChange={handleModelChange}>
                    <SelectTrigger id="studio-ai-model">
                      <SelectValue placeholder="Select model" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeProvider.models.map((m) => (
                        <SelectItem key={m.id} value={m.id}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <input
                    id="studio-ai-model"
                    type="text"
                    value={aiSelection.model}
                    onChange={(e) => handleModelChange(e.target.value)}
                    placeholder="Enter model ID"
                    className="h-8 rounded-lg bg-surface-sunken/70 px-2.5 text-sm text-content-primary focus-visible:bg-surface-raised focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-accent"
                  />
                )}
              </div>

              <div className="flex items-center justify-between pt-2 hairline-t">
                <span className="text-xs text-content-tertiary">API keys & regions</span>
                <Link
                  href="/settings"
                  className="text-xs font-medium text-accent underline-offset-2 hover:underline"
                >
                  Open settings
                </Link>
              </div>
            </div>
          </PopoverContent>
        </Popover>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            aria-label="Clear chat thread"
            title="Clear chat thread"
            onClick={() => {
              setLastError(null);
              setResetSignal((n) => n + 1);
            }}
          >
            <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            iconOnly
            asChild
            aria-label="Configure AI settings"
            title="Configure AI settings"
          >
            <Link href="/settings">
              <Settings className="size-3.5 shrink-0" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Inline error banner when API key / provider config fails */}
      {lastError && (
        <div
          role="alert"
          className="mx-3 mt-2.5 flex items-start gap-2 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="font-medium">{lastError.title}</p>
            <p className="break-words">{lastError.message}</p>
            {lastError.action && <p className="text-danger/85">{lastError.action}</p>}
            <Link href="/settings" className="mt-0.5 font-medium underline underline-offset-2">
              Open AI settings
            </Link>
          </div>
        </div>
      )}

      {/* Assistant-UI Thread + Composer */}
      <EmailToolApplyContext.Provider value={applyContextValue}>
        <AssistantRuntimeProvider runtime={runtime}>
          <ThreadBridge
            pendingPrompt={pendingPrompt}
            onConsumed={onPendingPromptConsumed}
            resetSignal={resetSignal}
          />

          <ThreadPrimitive.Root className="flex min-h-0 flex-1 flex-col">
            <ThreadPrimitive.Viewport className="flex min-h-0 flex-1 flex-col overflow-y-auto py-3">
              <ThreadPrimitive.Empty>
                <div className="flex flex-1 flex-col justify-between gap-6 px-4 py-4">
                  <div className="flex items-center gap-2.5">
                    <div className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-surface-sunken/70 text-content-secondary">
                      <Mail className="size-4 shrink-0" aria-hidden="true" />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-base font-semibold tracking-tight text-balance text-content-primary">
                        Design with AI
                      </h2>
                      <InfoTooltip
                        content="Describe the campaign, audience, or edits you want. Updates compile into React Email blocks and refresh the live preview automatically."
                        label="About AI email design"
                        side="right"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <p className="text-xs font-medium text-content-tertiary">Prompt starters</p>
                    <div className="flex flex-col gap-1.5">
                      {PROMPT_STARTERS.map((prompt) => (
                        <ThreadPrimitive.Suggestion key={prompt} prompt={prompt} send asChild>
                          <button
                            type="button"
                            onClick={() => setLastError(null)}
                            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl bg-surface-sunken/70 px-3.5 py-2.5 text-left text-sm text-content-primary transition-[background-color,transform] duration-150 ease-out hover:bg-surface-hover/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.98]"
                          >
                            <span className="text-pretty">{prompt}</span>
                            <ArrowUp
                              className="size-3.5 shrink-0 rotate-45 text-content-tertiary"
                              aria-hidden="true"
                            />
                          </button>
                        </ThreadPrimitive.Suggestion>
                      ))}
                    </div>
                  </div>
                </div>
              </ThreadPrimitive.Empty>

              <ThreadPrimitive.Messages>
                {({ message }) =>
                  message.role === "user" ? <UserMessage /> : <AssistantMessage />
                }
              </ThreadPrimitive.Messages>
            </ThreadPrimitive.Viewport>

            {/* Sleek, compact Composer */}
            <div className="bg-surface-page p-3 hairline-t">
              <ComposerPrimitive.Root className="flex flex-col gap-1.5 rounded-xl bg-surface-sunken/70 p-2 transition-colors duration-150 focus-within:bg-surface-raised focus-within:ring-1 focus-within:ring-accent">
                <ComposerPrimitive.Input
                  submitMode="enter"
                  rows={2}
                  maxRows={6}
                  placeholder="Describe layout, copy, or component edits…"
                  aria-label="Prompt the AI email designer"
                  onFocus={() => setLastError(null)}
                  className="w-full resize-none bg-transparent px-1.5 py-1 text-base text-content-primary placeholder:text-content-tertiary focus:outline-none pointer-fine:text-sm"
                />
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="text-[0.6875rem] text-content-tertiary">
                    Enter to send, Shift+Enter for newline
                  </span>

                  <AuiIf condition={(s) => s.thread.isRunning}>
                    <ComposerPrimitive.Cancel asChild>
                      <button
                        type="button"
                        aria-label="Stop generating"
                        className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg bg-surface-raised px-2.5 text-xs font-medium text-content-primary shadow-raised transition-[transform,background-color] duration-150 ease-out hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.97]"
                      >
                        <Square className="size-3 shrink-0 fill-current" aria-hidden="true" />
                        <span>Stop</span>
                      </button>
                    </ComposerPrimitive.Cancel>
                  </AuiIf>

                  <AuiIf condition={(s) => !s.thread.isRunning}>
                    <ComposerPrimitive.Send asChild>
                      <button
                        type="submit"
                        aria-label="Send prompt"
                        className="inline-flex size-7 cursor-pointer items-center justify-center rounded-lg bg-primary text-primary-foreground transition-[transform,background-color] duration-150 ease-out hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.97]"
                      >
                        <ArrowUp className="size-3.5 shrink-0" aria-hidden="true" />
                      </button>
                    </ComposerPrimitive.Send>
                  </AuiIf>
                </div>
              </ComposerPrimitive.Root>
            </div>
          </ThreadPrimitive.Root>
        </AssistantRuntimeProvider>
      </EmailToolApplyContext.Provider>
    </section>
  );
}
