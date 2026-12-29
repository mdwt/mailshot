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
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ImagePlus,
  Loader2,
  Mic,
  MicOff,
  Search,
  Settings,
  Square,
  SquarePen,
  Upload,
  X,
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
  Input,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tooltip,
} from "@/components/ui";
import { formatFriendlyError, studioFetch, toFriendlyError } from "@/lib/errors";
import { cn } from "@/lib/utils";

const PROMPT_STARTERS = [
  {
    label: "Onboarding welcome",
    prompt: "Draft a 3-step onboarding welcome email with a clean hero and checklist",
  },
  {
    label: "Product launch bento",
    prompt: "Build a product launch email with a bento grid, video embed, and KPI stats",
  },
  {
    label: "Weekly newsletter",
    prompt:
      "Create a weekly newsletter digest with a masthead, curated articles, and feedback poll",
  },
  {
    label: "Founder note",
    prompt: "Write a warm founder letter with a pull quote, short checklist, and signature",
  },
] as const;

interface CuratedGif {
  id: string;
  label: string;
  tags: string;
  url: string;
}

const CURATED_GIFS: CuratedGif[] = [
  {
    id: "confetti",
    label: "Celebration",
    tags: "celebrate confetti party launch congrats welcome",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExaXJqY3U0Y3A4dG5zZzZ5cnBqN2x1dXJzZGFvZWNyMHFzOGh2bWZ2eiZlcD12MV9naWZzX3NlYXJjaCZjdD1n/26tOZ42Mg6pbTUPHW/giphy.gif",
  },
  {
    id: "rocket",
    label: "Rocket launch",
    tags: "launch rocket ship release product announce",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExZnN6OHV2cXVvOHR0c2Z1YWV6ZGNrN2JxdXJ2eWZ4dHF6M3Z0NHB3eSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/mi6DsSSNKDbUY/giphy.gif",
  },
  {
    id: "thumbs-up",
    label: "Thumbs up",
    tags: "approve great nice yes thumbs up success",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM2Z4Z3F1dTFqZW1rM3o3NXV5cHRiNnJ3eGJ1dGx6M2J5a2N2emN4ZCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/111ebonMs90YLu/giphy.gif",
  },
  {
    id: "welcome-wave",
    label: "Friendly wave",
    tags: "hello hi wave welcome onboarding intro",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExN2x0aTJ0bTNqNHZ6dXN2d2s4cjV5b3l1bm9jOXBqNXl6cnZ1NnR4ZCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/xT9IgG50Fb7Mi0prBC/giphy.gif",
  },
  {
    id: "applause",
    label: "Applause",
    tags: "clap bravo thanks appreciation milestone",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExb3I0ZDBrZ3B5bmh5b3B2ZXR5Z3l6OTF4d2E1dHh0d2Q2OG56OXg4aCZlcD12MV9naWZzX3NlYXJjaCZjdD1n/l3q2XhfQ8oCkm1Ts4/giphy.gif",
  },
  {
    id: "typing",
    label: "Shipping fast",
    tags: "code work build shipping productivity update",
    url: "https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExM211NHh5Z3Z6eHhqZ2R3Z2t1NnU3cGVkNWV4eG5qN3J2bTZzNmR2byZlcD12MV9naWZzX3NlYXJjaCZjdD1n/13HgwGsXF0aiGY/giphy.gif",
  },
];

export interface ComposerAttachment {
  id: string;
  name: string;
  url: string;
  previewUrl: string;
  mediaType: string;
  kind: "image" | "gif";
  uploading?: boolean;
}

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

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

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
    // Fall through
  }
  return toFriendlyError(raw, "generate email updates");
}

function getShortModelLabel(provider: AiProviderSummary | undefined, modelId: string): string {
  const known = provider?.models.find((m) => m.id === modelId);
  if (known?.label) return known.label;
  if (modelId.length > 22) return `${modelId.slice(0, 20)}…`;
  return modelId;
}

function FormattedAssistantText({ text }: TextMessagePartProps) {
  const [copied, setCopied] = React.useState(false);
  const lines = text.split("\n");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      toast.error("Couldn't copy text to clipboard.");
    }
  };

  return (
    <div className="group/text relative flex flex-col gap-1.5 text-sm leading-relaxed text-content-primary">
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
      {text.trim().length > 0 && (
        <div className="mt-0.5 flex items-center gap-1 opacity-0 transition-opacity duration-150 group-hover/text:opacity-100 focus-within:opacity-100">
          <button
            type="button"
            onClick={handleCopy}
            aria-label="Copy response"
            className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-md px-1.5 text-[11px] text-content-tertiary hover:bg-surface-hover hover:text-content-primary"
          >
            {copied ? (
              <Check className="size-3 text-success" aria-hidden="true" />
            ) : (
              <Copy className="size-3" aria-hidden="true" />
            )}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      )}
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
      <div className="my-1.5 flex items-center gap-2 rounded-xl bg-surface-sunken/80 px-3 py-2 text-xs text-content-secondary">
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
      <div className="my-1.5 flex items-center gap-2 rounded-xl bg-danger-soft px-3 py-2 text-xs text-danger">
        <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
        <span>Couldn&apos;t apply that layout update. Try rephrasing your request.</span>
      </div>
    );
  }

  return (
    <div className="my-1.5 flex items-center justify-between gap-2 rounded-xl bg-surface-sunken/80 px-3 py-2 text-xs">
      <div className="flex min-w-0 items-center gap-2">
        <CheckCircle2 className="size-3.5 shrink-0 text-success" aria-hidden="true" />
        <span className="truncate text-content-primary">
          <span className="font-medium">Updated email</span>
          {summary ? ` — ${summary}` : ""}
        </span>
      </div>
      {result?.spec && ctx && (
        <button
          type="button"
          onClick={() => ctx.onApplyEmailUpdate(result)}
          className="shrink-0 cursor-pointer rounded-md bg-surface-raised px-2 py-0.5 text-[11px] font-medium text-content-secondary shadow-raised hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        >
          Re-apply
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
    <MessagePrimitive.Root className="flex justify-end px-3.5 py-1.5">
      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-surface-sunken px-3.5 py-2.5 text-sm leading-relaxed text-content-primary break-words">
        <MessagePrimitive.Parts />
      </div>
    </MessagePrimitive.Root>
  );
}

function AssistantMessage() {
  return (
    <MessagePrimitive.Root className="flex flex-col gap-1 px-4 py-2">
      <MessagePrimitive.Parts components={ASSISTANT_PART_COMPONENTS} />
      <MessagePrimitive.Error>
        <ErrorPrimitive.Root className="mt-1.5 flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2 text-xs text-danger">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <ErrorPrimitive.Message className="break-words" />
            <Link href="/settings" className="font-medium underline underline-offset-2">
              Open AI settings
            </Link>
          </div>
        </ErrorPrimitive.Root>
      </MessagePrimitive.Error>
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

interface StudioComposerBarProps {
  attachments: ComposerAttachment[];
  onUploadFiles: (files: FileList | File[]) => void;
  onAddGifUrl: (url: string, label?: string) => void;
  onRemoveAttachment: (id: string) => void;
  onBeforeSend: () => void;
  onClearError: () => void;
  aiSelection: StudioAiSelection;
  providerList: AiProviderSummary[];
  activeProvider: AiProviderSummary | undefined;
  onProviderChange: (providerId: string) => void;
  onModelChange: (modelId: string) => void;
}

function StudioComposerBar({
  attachments,
  onUploadFiles,
  onAddGifUrl,
  onRemoveAttachment,
  onBeforeSend,
  onClearError,
  aiSelection,
  providerList,
  activeProvider,
  onProviderChange,
  onModelChange,
}: StudioComposerBarProps) {
  const aui = useAui();
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [gifOpen, setGifOpen] = React.useState(false);
  const [gifQuery, setGifQuery] = React.useState("");
  const [gifUrlInput, setGifUrlInput] = React.useState("");
  const [isListening, setIsListening] = React.useState(false);
  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null);
  const baseTextBeforeVoiceRef = React.useRef("");

  const isUploading = attachments.some((a) => a.uploading);

  const filteredGifs = React.useMemo(() => {
    const q = gifQuery.trim().toLowerCase();
    if (!q) return CURATED_GIFS;
    return CURATED_GIFS.filter(
      (g) => g.label.toLowerCase().includes(q) || g.tags.toLowerCase().includes(q),
    );
  }, [gifQuery]);

  React.useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
    };
  }, []);

  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      toast.info("Voice dictation isn't supported in this browser. Try Chrome, Edge, or Safari.");
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language || "en-US";

      const currentText = aui.composer().getState().text ?? "";
      baseTextBeforeVoiceRef.current = currentText.trim();

      let finalTranscript = "";
      recognition.onresult = (event) => {
        let interim = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const piece = event.results[i]?.[0]?.transcript ?? "";
          if (event.results[i]?.isFinal) {
            finalTranscript += piece;
          } else {
            interim += piece;
          }
        }
        const combined = [baseTextBeforeVoiceRef.current, `${finalTranscript}${interim}`.trim()]
          .filter(Boolean)
          .join(" ");
        aui.composer().setText(combined);
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === "not-allowed") {
          toast.error("Microphone permission blocked", {
            description: "Allow microphone access in your browser settings to use voice input.",
          });
        } else if (event.error !== "aborted") {
          toast.error("Voice input stopped unexpectedly.");
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      toast.error("Couldn't start voice dictation.");
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item && item.kind === "file" && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      event.preventDefault();
      onUploadFiles(imageFiles);
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      onUploadFiles(files);
    }
  };

  const handleSubmitGifUrl = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = gifUrlInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      toast.error("Enter a valid image or GIF URL starting with https://");
      return;
    }
    onAddGifUrl(trimmed);
    setGifUrlInput("");
    setGifOpen(false);
  };

  return (
    <div
      className="shrink-0 bg-surface-page px-3 pt-2 pb-3"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsDragging(false);
        }
      }}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
        multiple
        className="sr-only"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onUploadFiles(e.target.files);
          }
          e.target.value = "";
        }}
      />

      <ComposerPrimitive.Root
        onSubmit={() => {
          if (isListening) {
            recognitionRef.current?.stop();
            setIsListening(false);
          }
          onBeforeSend();
        }}
        className={cn(
          "relative flex flex-col rounded-2xl border bg-surface-raised shadow-raised transition-[border-color,box-shadow,background-color] duration-150",
          isDragging
            ? "border-accent bg-accent-soft/25 ring-2 ring-accent/35"
            : "border-border-subtle focus-within:border-border-strong",
        )}
      >
        {/* Drag-and-drop overlay */}
        {isDragging && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-2xl bg-surface-raised/90 text-xs font-medium text-accent">
            <Upload className="mr-1.5 size-4" aria-hidden="true" />
            <span>Drop image or GIF to attach</span>
          </div>
        )}

        {/* Attached images & GIFs preview strip */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-3 pt-3 pb-1">
            {attachments.map((item) => (
              <div
                key={item.id}
                className="group relative size-13 overflow-hidden rounded-xl border border-border-subtle bg-surface-sunken"
              >
                <img
                  src={item.previewUrl}
                  alt={item.name}
                  className={cn("size-full object-cover", item.uploading && "opacity-50")}
                />
                {item.uploading && (
                  <div className="absolute inset-0 flex items-center justify-center bg-surface-page/50">
                    <Loader2
                      className="size-4 animate-spin text-content-primary motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                  </div>
                )}
                {item.kind === "gif" && !item.uploading && (
                  <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1 py-0.5 text-[9px] leading-none font-semibold text-white">
                    GIF
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${item.name}`}
                  onClick={() => onRemoveAttachment(item.id)}
                  className="absolute top-1 right-1 inline-flex size-4 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                >
                  <X className="size-2.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Auto-growing prompt input */}
        <ComposerPrimitive.Input
          submitMode="enter"
          rows={1}
          maxRows={6}
          placeholder="Ask AI to design or edit this email…"
          aria-label="Prompt the AI email designer"
          onFocus={onClearError}
          onPaste={handlePaste}
          className="min-h-[44px] w-full resize-none bg-transparent px-3.5 pt-3 pb-1.5 text-base leading-relaxed text-content-primary placeholder:text-content-tertiary focus:outline-none pointer-fine:text-sm"
        />

        {/* Bottom action toolbar inside composer */}
        <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
          <div className="flex min-w-0 items-center gap-0.5">
            {/* Upload Image / GIF */}
            <Tooltip content="Upload image or GIF" side="top">
              <button
                type="button"
                aria-label="Upload image or GIF"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex size-8 cursor-pointer items-center justify-center rounded-lg text-content-secondary transition-colors hover:bg-surface-hover hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              >
                <ImagePlus className="size-4 shrink-0" aria-hidden="true" />
              </button>
            </Tooltip>

            {/* GIF Picker Popover */}
            <Popover open={gifOpen} onOpenChange={setGifOpen}>
              <Tooltip content="Add GIF" side="top">
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label="Add GIF"
                    className={cn(
                      "inline-flex h-8 cursor-pointer items-center justify-center rounded-lg px-2 text-[11px] font-semibold tracking-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent",
                      gifOpen
                        ? "bg-surface-hover text-content-primary"
                        : "text-content-secondary hover:bg-surface-hover hover:text-content-primary",
                    )}
                  >
                    GIF
                  </button>
                </PopoverTrigger>
              </Tooltip>
              <PopoverContent side="top" align="start" sideOffset={8} className="w-80 p-3">
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-content-primary">Add GIF</p>
                    <button
                      type="button"
                      onClick={() => {
                        setGifOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="cursor-pointer text-xs font-medium text-accent hover:underline"
                    >
                      Upload .gif
                    </button>
                  </div>

                  <Input
                    variant="search"
                    value={gifQuery}
                    onChange={(e) => setGifQuery(e.target.value)}
                    placeholder="Filter GIFs…"
                    aria-label="Filter GIFs"
                    leadingIcon={<Search className="size-3.5" />}
                  />

                  <div className="grid max-h-44 grid-cols-3 gap-1.5 overflow-y-auto">
                    {filteredGifs.map((gif) => (
                      <button
                        key={gif.id}
                        type="button"
                        onClick={() => {
                          onAddGifUrl(gif.url, `${gif.label}.gif`);
                          setGifOpen(false);
                        }}
                        className="group relative aspect-square cursor-pointer overflow-hidden rounded-lg bg-surface-sunken focus-visible:outline-2 focus-visible:outline-accent"
                      >
                        <img
                          src={gif.url}
                          alt={gif.label}
                          loading="lazy"
                          className="size-full object-cover transition-transform duration-150 group-hover:scale-105"
                        />
                        <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/75 to-transparent px-1.5 py-1 text-left text-[10px] font-medium text-white">
                          {gif.label}
                        </span>
                      </button>
                    ))}
                  </div>

                  <form
                    onSubmit={handleSubmitGifUrl}
                    className="flex items-center gap-1.5 pt-1 hairline-t"
                  >
                    <div className="min-w-0 flex-1">
                      <Input
                        value={gifUrlInput}
                        onChange={(e) => setGifUrlInput(e.target.value)}
                        placeholder="Paste GIF or image URL…"
                        aria-label="Paste GIF or image URL"
                      />
                    </div>
                    <Button type="submit" size="sm" variant="primary">
                      Add
                    </Button>
                  </form>
                </div>
              </PopoverContent>
            </Popover>

            {/* Compact Model Picker inside composer footer (Claude / v0 pattern) */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="inline-flex h-8 max-w-[165px] cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-medium text-content-secondary transition-colors hover:bg-surface-hover hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
                >
                  <span className="truncate">
                    {getShortModelLabel(activeProvider, aiSelection.model)}
                  </span>
                  <ChevronDown
                    className="size-3 shrink-0 text-content-tertiary"
                    aria-hidden="true"
                  />
                </button>
              </PopoverTrigger>
              <PopoverContent side="top" align="start" sideOffset={8} className="w-72 p-3.5">
                <div className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-content-primary">Model</p>
                    <Badge tone="neutral">{activeProvider?.label ?? aiSelection.provider}</Badge>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="studio-ai-provider"
                      className="text-xs font-medium text-content-secondary"
                    >
                      Provider
                    </label>
                    <Select value={aiSelection.provider} onValueChange={onProviderChange}>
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
                      <Select value={aiSelection.model} onValueChange={onModelChange}>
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
                      <Input
                        id="studio-ai-model"
                        value={aiSelection.model}
                        onChange={(e) => onModelChange(e.target.value)}
                        placeholder="Enter model ID"
                      />
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-2 hairline-t">
                    <span className="text-xs text-content-tertiary">
                      Keys &amp; Bedrock regions
                    </span>
                    <Link
                      href="/settings"
                      className="text-xs font-medium text-accent underline-offset-2 hover:underline"
                    >
                      Settings
                    </Link>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {/* Voice Dictation */}
            <Tooltip content={isListening ? "Stop voice input" : "Voice input"} side="top">
              <button
                type="button"
                aria-label={isListening ? "Stop voice input" : "Start voice input"}
                aria-pressed={isListening}
                onClick={toggleVoiceInput}
                className={cn(
                  "inline-flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent",
                  isListening
                    ? "bg-danger-soft text-danger ring-2 ring-danger/35"
                    : "text-content-secondary hover:bg-surface-hover hover:text-content-primary",
                )}
              >
                {isListening ? (
                  <MicOff className="size-4 shrink-0 animate-pulse" aria-hidden="true" />
                ) : (
                  <Mic className="size-4 shrink-0" aria-hidden="true" />
                )}
              </button>
            </Tooltip>

            {/* Primary Circular Send / Stop */}
            <AuiIf condition={(s) => s.thread.isRunning}>
              <ComposerPrimitive.Cancel asChild>
                <button
                  type="button"
                  aria-label="Stop generating"
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-[transform,background-color] duration-150 ease-out hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.95]"
                >
                  <Square className="size-3 shrink-0 fill-current" aria-hidden="true" />
                </button>
              </ComposerPrimitive.Cancel>
            </AuiIf>

            <AuiIf condition={(s) => !s.thread.isRunning}>
              <ComposerPrimitive.Send asChild>
                <button
                  type="submit"
                  disabled={isUploading}
                  aria-label="Send message"
                  className="inline-flex size-8 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground transition-[transform,background-color] duration-150 ease-out hover:bg-primary-hover disabled:pointer-events-none disabled:opacity-35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.95]"
                >
                  {isUploading ? (
                    <Loader2
                      className="size-3.5 shrink-0 animate-spin motion-reduce:animate-none"
                      aria-hidden="true"
                    />
                  ) : (
                    <ArrowUp className="size-4 shrink-0" aria-hidden="true" />
                  )}
                </button>
              </ComposerPrimitive.Send>
            </AuiIf>
          </div>
        </div>
      </ComposerPrimitive.Root>
    </div>
  );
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
  const [attachments, setAttachments] = React.useState<ComposerAttachment[]>([]);
  const appliedIdsRef = React.useRef<Set<string>>(new Set());

  const requestStateRef = React.useRef({
    currentSpec,
    currentSubject,
    theme,
    aiConfig: {
      provider: aiSelection.provider,
      model: aiSelection.model,
    },
    attachedMedia: [] as Array<{
      name: string;
      url: string;
      previewUrl: string;
      mediaType: string;
      kind: "image" | "gif";
    }>,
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
      attachedMedia: attachments
        .filter((a) => !a.uploading)
        .map(({ name, url, previewUrl, mediaType, kind }) => ({
          name,
          url,
          previewUrl,
          mediaType,
          kind,
        })),
    };
  }, [currentSpec, currentSubject, theme, aiSelection, attachments]);

  React.useEffect(() => {
    let cancelled = false;
    studioFetch<{ aiProviders?: AiProviderSummary[] }>(
      "/api/settings",
      undefined,
      "load AI providers",
    )
      .then((data) => {
        if (!cancelled && data && Array.isArray(data.aiProviders) && data.aiProviders.length > 0) {
          setProviderList(data.aiProviders);
        }
      })
      .catch(() => {
        // Keep initial registry summary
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
          attachedMedia:
            requestStateRef.current.attachedMedia.length > 0
              ? requestStateRef.current.attachedMedia
              : undefined,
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

  const handleUploadFiles = React.useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).slice(0, 4);
    for (const file of files) {
      if (!file.type.startsWith("image/")) {
        toast.error(`"${file.name}" isn't a supported image or GIF.`);
        continue;
      }

      const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const localPreview = URL.createObjectURL(file);
      const kind: "gif" | "image" = file.type === "image/gif" ? "gif" : "image";

      setAttachments((prev) => [
        ...prev,
        {
          id: tempId,
          name: file.name,
          url: localPreview,
          previewUrl: localPreview,
          mediaType: file.type,
          kind,
          uploading: true,
        },
      ]);

      try {
        const formData = new FormData();
        formData.append("file", file);
        const uploaded = await studioFetch<{
          name: string;
          url: string;
          previewUrl: string;
          mediaType: string;
          kind: "image" | "gif";
          hosted: boolean;
        }>("/api/studio/media", { method: "POST", body: formData }, "upload the image");

        URL.revokeObjectURL(localPreview);
        setAttachments((prev) =>
          prev.map((item) =>
            item.id === tempId
              ? {
                  id: tempId,
                  name: uploaded.name,
                  url: uploaded.url,
                  previewUrl: uploaded.previewUrl,
                  mediaType: uploaded.mediaType,
                  kind: uploaded.kind,
                  uploading: false,
                }
              : item,
          ),
        );
      } catch (err) {
        URL.revokeObjectURL(localPreview);
        setAttachments((prev) => prev.filter((item) => item.id !== tempId));
        toast.error(formatFriendlyError(err, "attach the image"));
      }
    }
  }, []);

  const handleAddGifUrl = React.useCallback((url: string, label?: string) => {
    const isGif =
      /\.gif($|\?)/i.test(url) || url.includes("giphy.com") || url.includes("tenor.com");
    const name = label || (isGif ? "attached.gif" : "attached-image.png");
    setAttachments((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        url,
        previewUrl: url,
        mediaType: isGif ? "image/gif" : "image/png",
        kind: isGif ? "gif" : "image",
      },
    ]);
  }, []);

  const handleRemoveAttachment = React.useCallback((id: string) => {
    setAttachments((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleBeforeSend = React.useCallback(() => {
    setLastError(null);
    // Clear UI tray shortly after transport reads requestStateRef.current.attachedMedia
    window.setTimeout(() => {
      setAttachments([]);
    }, 80);
  }, []);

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
      className="flex h-full min-h-0 flex-1 flex-col bg-surface-page lg:hairline-r"
    >
      {/* Minimal top strip */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 px-3.5 hairline-b">
        <span className="text-xs font-medium text-content-secondary">Assistant</span>

        <div className="flex items-center gap-0.5">
          <Tooltip content="New conversation" side="bottom">
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              aria-label="New conversation"
              onClick={() => {
                setLastError(null);
                setAttachments([]);
                setResetSignal((n) => n + 1);
              }}
            >
              <SquarePen className="size-3.5 shrink-0" aria-hidden="true" />
            </Button>
          </Tooltip>
          <Tooltip content="AI provider settings" side="bottom">
            <Button variant="ghost" size="sm" iconOnly asChild aria-label="AI provider settings">
              <Link href="/settings">
                <Settings className="size-3.5 shrink-0" aria-hidden="true" />
              </Link>
            </Button>
          </Tooltip>
        </div>
      </div>

      {/* Inline friendly error banner */}
      {lastError && (
        <div
          role="alert"
          className="mx-3 mt-2.5 flex shrink-0 items-start gap-2 rounded-xl bg-danger-soft px-3 py-2 text-xs text-danger"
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
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={() => setLastError(null)}
            className="shrink-0 cursor-pointer rounded p-0.5 text-danger/70 hover:text-danger"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Assistant-UI Thread (flex-1) + Bottom-Pinned Composer (shrink-0) */}
      <EmailToolApplyContext.Provider value={applyContextValue}>
        <AssistantRuntimeProvider runtime={runtime}>
          <ThreadBridge
            pendingPrompt={pendingPrompt}
            onConsumed={onPendingPromptConsumed}
            resetSignal={resetSignal}
          />

          <ThreadPrimitive.Root className="relative flex min-h-0 flex-1 flex-col">
            <ThreadPrimitive.Viewport className="flex min-h-0 flex-1 flex-col overflow-y-auto">
              <ThreadPrimitive.Empty>
                <div className="flex flex-1 flex-col justify-end gap-5 px-4 pb-3 pt-8">
                  <h2 className="text-lg font-semibold tracking-tight text-balance text-content-primary">
                    What would you like to design?
                  </h2>

                  <div className="grid grid-cols-2 gap-1.5">
                    {PROMPT_STARTERS.map((starter) => (
                      <ThreadPrimitive.Suggestion
                        key={starter.label}
                        prompt={starter.prompt}
                        send
                        asChild
                      >
                        <button
                          type="button"
                          onClick={() => setLastError(null)}
                          className="flex cursor-pointer flex-col items-start gap-1 rounded-xl bg-surface-sunken/70 px-3 py-2.5 text-left transition-[background-color,transform] duration-150 ease-out hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent active:scale-[0.98]"
                        >
                          <span className="text-xs font-medium text-content-primary">
                            {starter.label}
                          </span>
                          <span className="line-clamp-2 text-[11px] leading-snug text-content-tertiary">
                            {starter.prompt}
                          </span>
                        </button>
                      </ThreadPrimitive.Suggestion>
                    ))}
                  </div>
                </div>
              </ThreadPrimitive.Empty>

              <div className="py-2">
                <ThreadPrimitive.Messages>
                  {({ message }) =>
                    message.role === "user" ? <UserMessage /> : <AssistantMessage />
                  }
                </ThreadPrimitive.Messages>
              </div>
            </ThreadPrimitive.Viewport>

            {/* Floating scroll-to-bottom pill */}
            <ThreadPrimitive.ScrollToBottom asChild>
              <button
                type="button"
                aria-label="Scroll to latest message"
                className="pointer-events-auto absolute bottom-24 left-1/2 z-10 inline-flex size-7 -translate-x-1/2 cursor-pointer items-center justify-center rounded-full border border-border-subtle bg-surface-raised text-content-secondary shadow-overlay transition-opacity hover:text-content-primary disabled:pointer-events-none disabled:opacity-0"
              >
                <ArrowDown className="size-3.5" aria-hidden="true" />
              </button>
            </ThreadPrimitive.ScrollToBottom>

            {/* Bottom-pinned multimodal composer */}
            <StudioComposerBar
              attachments={attachments}
              onUploadFiles={handleUploadFiles}
              onAddGifUrl={handleAddGifUrl}
              onRemoveAttachment={handleRemoveAttachment}
              onBeforeSend={handleBeforeSend}
              onClearError={() => setLastError(null)}
              aiSelection={aiSelection}
              providerList={providerList}
              activeProvider={activeProvider}
              onProviderChange={handleProviderChange}
              onModelChange={handleModelChange}
            />
          </ThreadPrimitive.Root>
        </AssistantRuntimeProvider>
      </EmailToolApplyContext.Provider>
    </section>
  );
}
