"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  AlertCircle,
  Check,
  Code2,
  Copy,
  Eye,
  FileJson,
  FileText,
  Layers,
  Monitor,
  Moon,
  RefreshCw,
  Search,
  Smartphone,
  Sun,
  UserCheck,
} from "lucide-react";
import { toast } from "sonner";
import type { Spec } from "@json-render/core";
import {
  EMAIL_COMPONENT_CATALOG_META,
  type CatalogComponentMeta,
} from "@mailshot/email-components/client";
import { ComponentLibrary } from "./component-library";
import type { StudioRenderResult } from "./types";
import {
  Badge,
  Button,
  InfoTooltip,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui";
import { cn } from "@/lib/utils";

const StudioCodeEditor = dynamic(() => import("./code-editor").then((m) => m.StudioCodeEditor), {
  ssr: false,
  loading: () => (
    <div className="flex h-full flex-col gap-2.5 bg-surface-sunken/70 p-4">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-4 w-72" />
      <Skeleton className="h-4 w-64" />
      <Skeleton className="h-4 w-56" />
    </div>
  ),
});

export interface EmailPreviewPaneProps {
  activeTemplateKey: string;
  spec: Spec | null;
  subject: string;
  rendered: StudioRenderResult;
  rendering: boolean;
  loadingTemplate: boolean;
  renderError: string | null;
  sampleData: Record<string, unknown>;
  onSampleDataChange: (next: Record<string, unknown>) => void;
  subscriberEmail: string;
  onSubscriberEmailChange: (email: string) => void;
  onApplyJsonSpec: (spec: Spec) => void;
  onInsertComponent: (component: CatalogComponentMeta) => void;
  onInsertComponentViaAi: (component: CatalogComponentMeta) => void;
  onSelectPreset: (presetId: string) => void;
  onManualRender: () => void;
  activeTab: string;
  onActiveTabChange: (tab: string) => void;
}

export function EmailPreviewPane({
  activeTemplateKey,
  spec,
  subject,
  rendered,
  rendering,
  loadingTemplate,
  renderError,
  sampleData,
  onSampleDataChange,
  subscriberEmail,
  onSubscriberEmailChange,
  onApplyJsonSpec,
  onInsertComponent,
  onInsertComponentViaAi,
  onSelectPreset,
  onManualRender,
  activeTab,
  onActiveTabChange,
}: EmailPreviewPaneProps) {
  const [viewport, setViewport] = React.useState<"desktop" | "mobile">("desktop");
  const [darkCanvas, setDarkCanvas] = React.useState(false);
  const [dataMode, setDataMode] = React.useState<"sample" | "subscriber">("sample");
  const [sampleJsonText, setSampleJsonText] = React.useState(() =>
    JSON.stringify(sampleData, null, 2),
  );
  const [sampleJsonError, setSampleJsonError] = React.useState<string | null>(null);
  const [lookupInput, setLookupInput] = React.useState(subscriberEmail);

  // JSON spec editor state
  const [specJsonDraft, setSpecJsonDraft] = React.useState(() =>
    spec ? JSON.stringify(spec, null, 2) : "",
  );
  const [specJsonError, setSpecJsonError] = React.useState<string | null>(null);
  const [specDirty, setSpecDirty] = React.useState(false);

  // HTML view mode (Liquid source vs rendered preview)
  const [htmlMode, setHtmlMode] = React.useState<"raw" | "preview">("raw");

  // Copy states (swap to checkmark for 1.5s)
  const [copiedHtml, setCopiedHtml] = React.useState(false);
  const [copiedText, setCopiedText] = React.useState(false);

  React.useEffect(() => {
    setSpecJsonDraft(spec ? JSON.stringify(spec, null, 2) : "");
    setSpecJsonError(null);
    setSpecDirty(false);
  }, [spec]);

  React.useEffect(() => {
    setSampleJsonText(JSON.stringify(sampleData, null, 2));
  }, [sampleData]);

  const handleCopy = async (content: string, kind: "html" | "text"): Promise<void> => {
    try {
      await navigator.clipboard.writeText(content);
      if (kind === "html") {
        setCopiedHtml(true);
        window.setTimeout(() => setCopiedHtml(false), 1500);
      } else {
        setCopiedText(true);
        window.setTimeout(() => setCopiedText(false), 1500);
      }
      toast.success(
        kind === "html" ? "Copied HTML to clipboard." : "Copied plain text to clipboard.",
      );
    } catch {
      toast.error("Couldn't copy to clipboard.");
    }
  };

  const handleApplySampleJson = () => {
    try {
      const parsed = JSON.parse(sampleJsonText) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setSampleJsonError("Sample data must be a JSON object.");
        return;
      }
      setSampleJsonError(null);
      onSubscriberEmailChange("");
      onSampleDataChange(parsed as Record<string, unknown>);
      toast.success("Sample Liquid data updated.");
    } catch {
      setSampleJsonError("Check the JSON syntax and try again.");
    }
  };

  const handleSubscriberLookup = (event: React.FormEvent) => {
    event.preventDefault();
    onSubscriberEmailChange(lookupInput.trim());
  };

  const handleSpecJsonChange = (nextValue: string) => {
    setSpecJsonDraft(nextValue);
    setSpecDirty(true);
    try {
      const parsed = JSON.parse(nextValue) as Record<string, unknown>;
      if (!parsed || typeof parsed.root !== "string" || !parsed.elements) {
        setSpecJsonError('Spec must include "root" and "elements".');
      } else {
        setSpecJsonError(null);
      }
    } catch {
      setSpecJsonError("Check the JSON syntax for missing quotes or brackets.");
    }
  };

  const handleApplySpecJson = () => {
    try {
      const parsed = JSON.parse(specJsonDraft) as Spec;
      if (!parsed || typeof parsed.root !== "string" || !parsed.elements) {
        setSpecJsonError('Spec must include "root" and "elements".');
        return;
      }
      setSpecJsonError(null);
      setSpecDirty(false);
      onApplyJsonSpec(parsed);
      toast.success("Email spec applied.");
    } catch {
      setSpecJsonError("Check the JSON syntax before applying.");
    }
  };

  const handleFormatSpecJson = () => {
    try {
      const parsed = JSON.parse(specJsonDraft);
      setSpecJsonDraft(JSON.stringify(parsed, null, 2));
      setSpecJsonError(null);
    } catch {
      setSpecJsonError("Fix JSON syntax errors before formatting.");
    }
  };

  const displayedHtml = htmlMode === "raw" ? rendered.rawHtml : rendered.previewHtml;

  const iframeSrcDoc = React.useMemo(() => {
    if (!darkCanvas) return rendered.previewHtml;
    const darkStyle =
      "<style>html{filter:invert(0.92) hue-rotate(180deg);background:#111111;}img,picture,video{filter:invert(1) hue-rotate(180deg);}</style>";
    if (rendered.previewHtml.includes("</head>")) {
      return rendered.previewHtml.replace("</head>", `${darkStyle}</head>`);
    }
    return `${darkStyle}${rendered.previewHtml}`;
  }, [rendered.previewHtml, darkCanvas]);

  return (
    <section
      aria-label="Live email preview and inspector"
      className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface-page"
    >
      {/* Subtle indeterminate busy bar while rendering */}
      {(rendering || loadingTemplate) && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 right-0 left-0 z-10 h-0.5 overflow-hidden bg-transparent"
        >
          <div className="studio-progress-bar h-full w-1/2 bg-accent" />
        </div>
      )}

      <Tabs
        value={activeTab}
        onValueChange={onActiveTabChange}
        className="flex min-h-0 min-w-0 flex-1 flex-col"
      >
        {/* Top inspector tab strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 hairline-b">
          <TabsList>
            <TabsTrigger value="preview">
              <Eye className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Preview</span>
            </TabsTrigger>
            <TabsTrigger value="text">
              <FileText className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Plain text</span>
            </TabsTrigger>
            <TabsTrigger value="json">
              <FileJson className="size-3.5 shrink-0" aria-hidden="true" />
              <span>JSON spec</span>
            </TabsTrigger>
            <TabsTrigger value="html">
              <Code2 className="size-3.5 shrink-0" aria-hidden="true" />
              <span>HTML</span>
            </TabsTrigger>
            <TabsTrigger value="components">
              <Layers className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Components</span>
              <span className="text-[0.6875rem] text-content-tertiary tabular-nums">
                {EMAIL_COMPONENT_CATALOG_META.length}
              </span>
            </TabsTrigger>
          </TabsList>

          <div className="flex items-center gap-2">
            {renderError && (
              <Badge tone="danger" leadingIcon={<AlertCircle className="size-3" />}>
                Render error
              </Badge>
            )}
            <Button
              variant="ghost"
              size="sm"
              iconSide="left"
              loading={rendering}
              onClick={onManualRender}
              aria-label="Render email preview"
            >
              {!rendering && <RefreshCw className="size-3.5 shrink-0" aria-hidden="true" />}
              <span>Render</span>
            </Button>
          </div>
        </div>

        {/* 1. PREVIEW TAB */}
        <TabsContent
          value="preview"
          className="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
        >
          {/* Preview controls + Liquid data bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-page px-3 py-2 hairline-b">
            {/* Viewport + Dark canvas toggles */}
            <div className="flex items-center gap-2">
              <div
                role="group"
                aria-label="Preview viewport width"
                className="inline-flex items-center gap-0.5 rounded-lg bg-surface-sunken/70 p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={viewport === "desktop"}
                  onClick={() => setViewport("desktop")}
                  className={cn(
                    "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[calc(var(--radius-lg)-2px)] px-2 text-xs font-medium tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    viewport === "desktop"
                      ? "bg-surface-raised text-content-primary shadow-raised"
                      : "text-content-secondary hover:text-content-primary",
                  )}
                >
                  <Monitor className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>640px</span>
                </button>
                <button
                  type="button"
                  aria-pressed={viewport === "mobile"}
                  onClick={() => setViewport("mobile")}
                  className={cn(
                    "inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[calc(var(--radius-lg)-2px)] px-2 text-xs font-medium tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    viewport === "mobile"
                      ? "bg-surface-raised text-content-primary shadow-raised"
                      : "text-content-secondary hover:text-content-primary",
                  )}
                >
                  <Smartphone className="size-3.5 shrink-0" aria-hidden="true" />
                  <span>375px</span>
                </button>
              </div>

              <Button
                variant="ghost"
                size="sm"
                iconSide="left"
                aria-pressed={darkCanvas}
                onClick={() => setDarkCanvas((prev) => !prev)}
              >
                {darkCanvas ? (
                  <Sun className="size-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Moon className="size-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{darkCanvas ? "Light preview" : "Dark preview"}</span>
              </Button>
            </div>

            {/* Liquid data mode bar */}
            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Liquid preview data source"
                className="inline-flex items-center gap-0.5 rounded-lg bg-surface-sunken/70 p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={dataMode === "sample"}
                  onClick={() => {
                    setDataMode("sample");
                    if (subscriberEmail) {
                      onSubscriberEmailChange("");
                    }
                  }}
                  className={cn(
                    "inline-flex h-7 cursor-pointer items-center rounded-[calc(var(--radius-lg)-2px)] px-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    dataMode === "sample"
                      ? "bg-surface-raised text-content-primary shadow-raised"
                      : "text-content-secondary hover:text-content-primary",
                  )}
                >
                  Sample data
                </button>
                <button
                  type="button"
                  aria-pressed={dataMode === "subscriber"}
                  onClick={() => setDataMode("subscriber")}
                  className={cn(
                    "inline-flex h-7 cursor-pointer items-center rounded-[calc(var(--radius-lg)-2px)] px-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent",
                    dataMode === "subscriber"
                      ? "bg-surface-raised text-content-primary shadow-raised"
                      : "text-content-secondary hover:text-content-primary",
                  )}
                >
                  Subscriber
                </button>
              </div>

              {dataMode === "sample" ? (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="secondary" size="sm">
                      Edit sample JSON
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-80 p-3.5">
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-medium text-content-primary">
                          Liquid sample variables
                        </p>
                        <InfoTooltip
                          content="Used to render Liquid placeholders like {{ firstName }} and custom subscriber attributes in the live preview."
                          label="About Liquid sample variables"
                          side="left"
                        />
                      </div>
                      <textarea
                        aria-label="Sample Liquid JSON"
                        rows={7}
                        value={sampleJsonText}
                        onChange={(e) => setSampleJsonText(e.target.value)}
                        className="w-full rounded-lg bg-surface-sunken/70 p-2.5 font-mono text-xs text-content-primary focus-visible:bg-surface-raised focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-accent"
                      />
                      {sampleJsonError && <p className="text-xs text-danger">{sampleJsonError}</p>}
                      <div className="flex justify-end">
                        <Button variant="secondary" size="sm" onClick={handleApplySampleJson}>
                          Apply data
                        </Button>
                      </div>
                    </div>
                  </PopoverContent>
                </Popover>
              ) : (
                <form onSubmit={handleSubscriberLookup} className="flex items-center gap-1.5">
                  <input
                    type="email"
                    aria-label="Subscriber email to preview"
                    value={lookupInput}
                    onChange={(e) => setLookupInput(e.target.value)}
                    placeholder="subscriber@company.com"
                    className="h-7 w-48 rounded-lg bg-surface-sunken/70 px-2.5 text-base text-content-primary placeholder:text-content-tertiary focus-visible:bg-surface-raised focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-accent pointer-fine:text-xs"
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    iconSide="left"
                    loading={rendering}
                  >
                    {!rendering && <Search className="size-3.5 shrink-0" aria-hidden="true" />}
                    <span>Lookup</span>
                  </Button>
                </form>
              )}
            </div>
          </div>

          {/* Rendered subject bar & subscriber lookup status */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-sunken/50 px-4 py-2 text-xs hairline-b">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 font-medium text-content-tertiary">Subject</span>
              {loadingTemplate ? (
                <Skeleton className="h-3.5 w-48" />
              ) : (
                <span className="truncate font-medium text-content-primary">
                  {rendered.renderedSubject || subject || "(No subject)"}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {rendered.subscriberFound && subscriberEmail && (
                <Badge tone="success" leadingIcon={<UserCheck className="size-3" />}>
                  {subscriberEmail}
                </Badge>
              )}
              {rendered.subscriberWarning && (
                <span className="text-warning">{rendered.subscriberWarning}</span>
              )}
            </div>
          </div>

          {renderError && (
            <div
              role="alert"
              className="mx-4 mt-3 flex items-center gap-2 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger"
            >
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              <span>{renderError}</span>
            </div>
          )}

          {/* Sandboxed iframe canvas (with clean skeleton while loading template) */}
          <div className="flex min-h-0 flex-1 justify-center overflow-auto bg-surface-sunken/70 p-4 sm:p-6">
            <div
              className={cn(
                "flex h-full min-h-[520px] w-full flex-col overflow-hidden rounded-xl bg-surface-raised shadow-raised transition-[max-width] duration-200 ease-out",
                viewport === "desktop" ? "max-w-[640px]" : "max-w-[375px]",
              )}
            >
              {loadingTemplate ? (
                <div className="flex flex-1 flex-col gap-5 p-8">
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-5 w-28" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                  <Skeleton className="h-8 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                  <Skeleton className="h-40 w-full rounded-xl" />
                  <div className="grid grid-cols-2 gap-3">
                    <Skeleton className="h-24 rounded-xl" />
                    <Skeleton className="h-24 rounded-xl" />
                  </div>
                </div>
              ) : (
                <iframe
                  title="Live email preview"
                  srcDoc={iframeSrcDoc}
                  sandbox="allow-same-origin"
                  className="h-full min-h-[520px] w-full flex-1 border-0 bg-surface-page"
                />
              )}
            </div>
          </div>
        </TabsContent>

        {/* 2. PLAIN TEXT TAB */}
        <TabsContent
          value="text"
          className="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
        >
          <div className="flex items-center justify-between gap-2 px-4 py-2 hairline-b">
            <div className="flex items-center gap-3 text-xs tabular-nums">
              <span className="text-content-secondary">Plain-text fallback</span>
              <span className="text-content-tertiary">
                {rendered.previewText.length.toLocaleString()} chars
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              iconSide="left"
              onClick={() => handleCopy(rendered.previewText, "text")}
            >
              {copiedText ? (
                <Check className="size-3.5 shrink-0 text-success" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{copiedText ? "Copied" : "Copy text"}</span>
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto bg-surface-sunken/70 p-4 sm:p-6">
            <div className="mx-auto max-w-2xl rounded-xl bg-surface-raised p-5 shadow-raised">
              {loadingTemplate ? (
                <div className="flex flex-col gap-2.5">
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-5/6" />
                </div>
              ) : (
                <pre className="whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-content-primary">
                  {rendered.previewText || "(No plain-text output generated yet)"}
                </pre>
              )}
            </div>
          </div>
        </TabsContent>

        {/* 3. JSON SPEC TAB */}
        <TabsContent
          value="json"
          className="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 hairline-b">
            <div className="flex items-center gap-2">
              <span className="text-xs text-content-secondary">JSON specification</span>
              {specJsonError ? (
                <Badge tone="danger">Invalid JSON</Badge>
              ) : specDirty ? (
                <Badge tone="warning">Unapplied edits</Badge>
              ) : (
                <Badge tone="success">Synced</Badge>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                variant="ghost"
                size="sm"
                onClick={handleFormatSpecJson}
                disabled={Boolean(specJsonError) || !specJsonDraft}
              >
                Format
              </Button>
              <Button
                variant="secondary"
                size="sm"
                loading={rendering}
                onClick={handleApplySpecJson}
                disabled={Boolean(specJsonError) || !specJsonDraft}
              >
                Apply JSON
              </Button>
            </div>
          </div>

          {specJsonError && (
            <div
              role="alert"
              className="flex items-center gap-2 bg-danger-soft px-4 py-2 text-xs text-danger hairline-b"
            >
              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{specJsonError}</span>
            </div>
          )}

          <div className="min-h-0 flex-1 overflow-hidden">
            {spec ? (
              <StudioCodeEditor
                value={specJsonDraft}
                language="json"
                onChange={handleSpecJsonChange}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
                <p className="text-sm font-medium text-content-primary">
                  No JSON spec attached to this template
                </p>
                <p className="max-w-sm text-xs text-pretty text-content-secondary">
                  This template was loaded from raw HTML. Ask the AI designer to convert it into
                  blocks, insert a component, or switch to a starter preset.
                </p>
              </div>
            )}
          </div>
        </TabsContent>

        {/* 4. HTML TAB */}
        <TabsContent
          value="html"
          className="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 hairline-b">
            <div className="flex items-center gap-2">
              <div
                role="group"
                aria-label="HTML source mode"
                className="inline-flex items-center gap-0.5 rounded-lg bg-surface-sunken/70 p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={htmlMode === "raw"}
                  onClick={() => setHtmlMode("raw")}
                  className={cn(
                    "inline-flex h-7 cursor-pointer items-center rounded-[calc(var(--radius-lg)-2px)] px-2 text-xs font-medium",
                    htmlMode === "raw"
                      ? "bg-surface-raised text-content-primary shadow-raised"
                      : "text-content-secondary hover:text-content-primary",
                  )}
                >
                  Liquid HTML
                </button>
                <button
                  type="button"
                  aria-pressed={htmlMode === "preview"}
                  onClick={() => setHtmlMode("preview")}
                  className={cn(
                    "inline-flex h-7 cursor-pointer items-center rounded-[calc(var(--radius-lg)-2px)] px-2 text-xs font-medium",
                    htmlMode === "preview"
                      ? "bg-surface-raised text-content-primary shadow-raised"
                      : "text-content-secondary hover:text-content-primary",
                  )}
                >
                  Rendered HTML
                </button>
              </div>
              <span className="text-xs text-content-tertiary tabular-nums">
                {(new Blob([displayedHtml]).size / 1024).toFixed(1)} KB
              </span>
            </div>

            <Button
              variant="secondary"
              size="sm"
              iconSide="left"
              onClick={() => handleCopy(displayedHtml, "html")}
            >
              {copiedHtml ? (
                <Check className="size-3.5 shrink-0 text-success" aria-hidden="true" />
              ) : (
                <Copy className="size-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{copiedHtml ? "Copied" : "Copy HTML"}</span>
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <StudioCodeEditor value={displayedHtml} language="html" readOnly />
          </div>
        </TabsContent>

        {/* 5. COMPONENTS TAB (56-block library + 6 starter presets) */}
        <TabsContent
          value="components"
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden data-[state=inactive]:hidden"
        >
          <ComponentLibrary
            activeTemplateKey={activeTemplateKey}
            onInsertComponent={onInsertComponent}
            onInsertComponentViaAi={onInsertComponentViaAi}
            onSelectPreset={onSelectPreset}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}
