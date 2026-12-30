"use client";

import * as React from "react";
import { Eye, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import type { Spec } from "@json-render/core";
import { STARTER_EMAIL_SPECS, type CatalogComponentMeta } from "@mailshot/email-components/client";
import type { EmailBrandTheme, EmailTemplateSpecDocument } from "@mailshot/shared";
import { BrandThemeDialog } from "./brand-theme-dialog";
import { getPresetDisplayName, insertComponentIntoSpec } from "./component-library";
import { EmailPreviewPane } from "./email-preview-pane";
import { StudioChat, type PendingPrompt } from "./studio-chat";
import { StudioToolbar, type PublishTargets } from "./studio-toolbar";
import { TestSendDialog } from "./test-send-dialog";
import type {
  StudioAiSelection,
  StudioInitialData,
  StudioRenderResult,
  StudioTemplateSummary,
  UpdateEmailSpecToolResult,
} from "./types";
import { formatFriendlyError, studioFetch } from "@/lib/errors";
import { cn } from "@/lib/utils";

const DEFAULT_SAMPLE_DATA: Record<string, unknown> = {
  firstName: "Alex",
  email: "alex@example.com",
  company: "Northwind",
  plan: "Pro",
};

export interface StudioWorkbenchProps {
  initialData: StudioInitialData;
}

export function StudioWorkbench({ initialData }: StudioWorkbenchProps) {
  const [templateKey, setTemplateKey] = React.useState(initialData.templateKey);
  const [subject, setSubject] = React.useState(initialData.subject);
  const [previewText, setPreviewText] = React.useState(initialData.previewText);
  const [spec, setSpec] = React.useState<Spec | null>(initialData.spec);
  const [theme, setTheme] = React.useState<EmailBrandTheme>(initialData.theme);
  const [rendered, setRendered] = React.useState<StudioRenderResult>(initialData.rendered);
  const [rendering, setRendering] = React.useState(false);
  const [renderError, setRenderError] = React.useState<string | null>(null);

  const [sampleData, setSampleData] = React.useState<Record<string, unknown>>(DEFAULT_SAMPLE_DATA);
  const [subscriberEmail, setSubscriberEmail] = React.useState("");

  const [templates, setTemplates] = React.useState<StudioTemplateSummary[]>(initialData.templates);
  const [loadingTemplate, setLoadingTemplate] = React.useState(false);
  const [publishing, setPublishing] = React.useState(false);

  const [publishTargets, setPublishTargets] = React.useState<PublishTargets>({
    s3: initialData.awsConfigured,
    local: initialData.localAvailable,
  });

  const [aiSelection, setAiSelection] = React.useState<StudioAiSelection>(initialData.aiSelection);

  const [brandOpen, setBrandOpen] = React.useState(false);
  const [testSendOpen, setTestSendOpen] = React.useState(false);
  const [mobilePane, setMobilePane] = React.useState<"chat" | "preview">("preview");
  const [activeTab, setActiveTab] = React.useState<string>("preview");
  const [pendingPrompt, setPendingPrompt] = React.useState<PendingPrompt | null>(null);

  const didMountRef = React.useRef(false);
  const rawHtmlFallbackRef = React.useRef<string>(initialData.rendered.rawHtml);
  const rawTextFallbackRef = React.useRef<string>(initialData.rendered.rawText);

  React.useEffect(() => {
    if (initialData.initialNotice) {
      toast.info(initialData.initialNotice);
    }
  }, [initialData.initialNotice]);

  const executeRender = React.useCallback(
    async (signal?: AbortSignal, notify = false) => {
      setRendering(true);
      setRenderError(null);
      const toastId = notify ? toast.loading("Rendering preview…") : undefined;

      try {
        const data = await studioFetch<StudioRenderResult>(
          "/api/studio/render",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal,
            body: JSON.stringify(
              spec
                ? {
                    spec,
                    theme,
                    subject,
                    sampleData,
                    subscriberEmail: subscriberEmail || undefined,
                  }
                : {
                    rawHtml: rawHtmlFallbackRef.current,
                    rawText: rawTextFallbackRef.current,
                    subject,
                    sampleData,
                    subscriberEmail: subscriberEmail || undefined,
                  },
            ),
          },
          "render the email preview",
        );

        if (!signal?.aborted) {
          setRendered(data);
          if (toastId !== undefined) {
            toast.success("Preview updated.", { id: toastId });
          }
        }
      } catch (err) {
        if (signal?.aborted) return;
        const msg = formatFriendlyError(err, "render the email preview");
        setRenderError(msg);
        if (toastId !== undefined) {
          toast.error(msg, { id: toastId });
        }
      } finally {
        if (!signal?.aborted) {
          setRendering(false);
        }
      }
    },
    [spec, theme, subject, sampleData, subscriberEmail],
  );

  // Debounced server-side re-render when spec, theme, subject, or Liquid context changes
  React.useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void executeRender(controller.signal, false);
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [executeRender]);

  const handleManualRender = React.useCallback(() => {
    void executeRender(undefined, true);
  }, [executeRender]);

  const refreshTemplateList = React.useCallback(async () => {
    try {
      const data = await studioFetch<{
        templates?: StudioTemplateSummary[];
      }>("/api/studio/templates", undefined, "refresh templates");
      if (Array.isArray(data.templates)) {
        setTemplates(data.templates);
      }
    } catch {
      // Non-fatal refresh error.
    }
  }, []);

  const handleSelectPreset = React.useCallback((presetId: string) => {
    const preset = STARTER_EMAIL_SPECS.find((p) => p.id === presetId);
    if (!preset) return;
    setTemplateKey(`broadcasts/${preset.id}`);
    setSubject(preset.subject);
    setPreviewText(preset.previewText);
    setSpec(preset.spec);
    setActiveTab("preview");
    toast.success(`Loaded "${getPresetDisplayName(preset)}" preset.`);
  }, []);

  const handleSelectTemplate = React.useCallback(async (key: string) => {
    setLoadingTemplate(true);
    const toastId = toast.loading(`Loading "${key}"…`);
    try {
      const encoded = key
        .split("/")
        .map((seg) => encodeURIComponent(seg))
        .join("/");
      const data = await studioFetch<{
        templateKey?: string;
        html?: string;
        text?: string;
        spec?: EmailTemplateSpecDocument | null;
        source?: "s3" | "local";
      }>(`/api/studio/templates/${encoded}`, undefined, `load "${key}"`);

      setTemplateKey(data.templateKey ?? key);

      if (data.spec && data.spec.spec) {
        setSubject(data.spec.subject ?? "");
        setPreviewText(data.spec.previewText ?? "");
        setSpec(data.spec.spec as unknown as Spec);
        setActiveTab("preview");
        toast.success(`Loaded "${key}" (${data.source ?? "saved"}).`, { id: toastId });
      } else {
        rawHtmlFallbackRef.current = data.html ?? "";
        rawTextFallbackRef.current = data.text ?? "";
        setSpec(null);
        setRendered((prev) => ({
          ...prev,
          rawHtml: data.html ?? "",
          rawText: data.text ?? "",
          previewHtml: data.html ?? "",
          previewText: data.text ?? "",
        }));
        setActiveTab("preview");
        toast.info(
          `Loaded HTML-only template "${key}". Ask AI to convert it into editable blocks.`,
          { id: toastId },
        );
      }
    } catch (err) {
      toast.error(formatFriendlyError(err, `load "${key}"`), { id: toastId });
    } finally {
      setLoadingTemplate(false);
    }
  }, []);

  const handleApplyAiEmailUpdate = React.useCallback((update: UpdateEmailSpecToolResult) => {
    setSpec(update.spec);
    if (typeof update.subject === "string" && update.subject.length > 0) {
      setSubject(update.subject);
    }
    if (typeof update.previewText === "string") {
      setPreviewText(update.previewText);
    }
    // Show immediate raw output while debounced Liquid render runs
    if (update.html) {
      rawHtmlFallbackRef.current = update.html;
      rawTextFallbackRef.current = update.text;
    }
    setMobilePane("preview");
  }, []);

  const handleInsertComponent = React.useCallback((component: CatalogComponentMeta) => {
    setSpec((prev) => insertComponentIntoSpec(prev, component));
    toast.success(`Inserted ${component.title}`, {
      action: {
        label: "Preview",
        onClick: () => {
          setActiveTab("preview");
          setMobilePane("preview");
        },
      },
    });
  }, []);

  const handleInsertComponentViaAi = React.useCallback((component: CatalogComponentMeta) => {
    const prompt = `Add a ${component.name} (${component.title}) block to this email in an appropriate position, matching the existing tone and brand style.`;
    setPendingPrompt({ id: Date.now(), text: prompt });
    setMobilePane("chat");
  }, []);

  const handlePublish = React.useCallback(async () => {
    const trimmedKey = templateKey.trim();
    if (!trimmedKey) {
      toast.error("Enter a template key before publishing.");
      return;
    }
    if (!spec) {
      toast.error("Generate or load a structured email spec before publishing.");
      return;
    }

    const targets = {
      s3: publishTargets.s3 && initialData.awsConfigured,
      local: publishTargets.local && initialData.localAvailable,
    };

    if (!targets.s3 && !targets.local) {
      toast.error(
        "No publish target is available. Connect AWS in Settings or open a local Mailshot project.",
      );
      return;
    }

    setPublishing(true);
    const toastId = toast.loading(`Publishing "${trimmedKey}"…`);

    try {
      const data = await studioFetch<{
        ok?: boolean;
        templateKey?: string;
        s3?: { keysWritten: string[] };
        local?: { htmlPath: string };
      }>(
        "/api/studio/templates",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            templateKey: trimmedKey,
            subject,
            previewText,
            spec,
            theme,
            targets,
          }),
        },
        "publish the template",
      );

      if (!data.ok) {
        toast.error("Couldn't publish the template. Please try again.", { id: toastId });
        return;
      }

      const destinations: string[] = [];
      if (data.s3) destinations.push("S3");
      if (data.local) destinations.push("local project");

      toast.success(
        `Published "${data.templateKey ?? trimmedKey}" to ${destinations.join(" and ")}.`,
        {
          id: toastId,
          description: "Wrote compiled HTML, plain text, and JSON spec artifacts.",
        },
      );
      void refreshTemplateList();
    } catch (err) {
      toast.error(formatFriendlyError(err, "publish the template"), { id: toastId });
    } finally {
      setPublishing(false);
    }
  }, [
    templateKey,
    spec,
    publishTargets,
    initialData.awsConfigured,
    initialData.localAvailable,
    subject,
    previewText,
    theme,
    refreshTemplateList,
  ]);

  const canPublish =
    Boolean(spec) &&
    templateKey.trim().length > 0 &&
    ((publishTargets.s3 && initialData.awsConfigured) ||
      (publishTargets.local && initialData.localAvailable));

  return (
    <div className="-mx-4 -my-6 flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden bg-surface-page sm:-mx-6 lg:-mx-8 lg:h-dvh xl:border-x xl:border-border-subtle">
      {/* Top Studio Toolbar */}
      <StudioToolbar
        templateKey={templateKey}
        onTemplateKeyChange={setTemplateKey}
        subject={subject}
        onSubjectChange={setSubject}
        templates={templates}
        presets={initialData.presets}
        loadingTemplate={loadingTemplate}
        onSelectPreset={handleSelectPreset}
        onSelectTemplate={handleSelectTemplate}
        onOpenBrandKit={() => setBrandOpen(true)}
        onOpenTestSend={() => setTestSendOpen(true)}
        publishTargets={publishTargets}
        onPublishTargetsChange={setPublishTargets}
        awsConfigured={initialData.awsConfigured}
        localAvailable={initialData.localAvailable}
        publishing={publishing}
        canPublish={canPublish}
        onPublish={handlePublish}
      />

      {/* Mobile pane toggle (< lg) */}
      <div className="grid grid-cols-2 gap-1 bg-surface-sunken/70 p-1.5 hairline-b lg:hidden">
        <button
          type="button"
          aria-pressed={mobilePane === "chat"}
          onClick={() => setMobilePane("chat")}
          className={cn(
            "inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm font-medium",
            mobilePane === "chat"
              ? "bg-surface-raised text-content-primary shadow-raised"
              : "text-content-secondary",
          )}
        >
          <MessageSquare className="size-3.5 shrink-0" aria-hidden="true" />
          <span>AI designer</span>
        </button>
        <button
          type="button"
          aria-pressed={mobilePane === "preview"}
          onClick={() => setMobilePane("preview")}
          className={cn(
            "inline-flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-lg text-sm font-medium",
            mobilePane === "preview"
              ? "bg-surface-raised text-content-primary shadow-raised"
              : "text-content-secondary",
          )}
        >
          <Eye className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Preview</span>
        </button>
      </div>

      {/* Main Split-Pane Workbench */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[400px_minmax(0,1fr)]">
        <div
          className={cn(
            "min-h-0 min-w-0 flex-col",
            mobilePane === "chat" ? "flex" : "hidden lg:flex",
          )}
        >
          <StudioChat
            currentSpec={spec}
            currentSubject={subject}
            theme={theme}
            aiSelection={aiSelection}
            onAiSelectionChange={setAiSelection}
            providers={initialData.providers}
            pendingPrompt={pendingPrompt}
            onPendingPromptConsumed={() => setPendingPrompt(null)}
            onApplyEmailUpdate={handleApplyAiEmailUpdate}
          />
        </div>

        <div
          className={cn(
            "min-h-0 min-w-0 flex-col overflow-hidden",
            mobilePane === "preview" ? "flex" : "hidden lg:flex",
          )}
        >
          <EmailPreviewPane
            activeTemplateKey={templateKey}
            spec={spec}
            subject={subject}
            rendered={rendered}
            rendering={rendering}
            loadingTemplate={loadingTemplate}
            renderError={renderError}
            sampleData={sampleData}
            onSampleDataChange={setSampleData}
            subscriberEmail={subscriberEmail}
            onSubscriberEmailChange={setSubscriberEmail}
            onApplyJsonSpec={setSpec}
            onInsertComponent={handleInsertComponent}
            onInsertComponentViaAi={handleInsertComponentViaAi}
            onSelectPreset={handleSelectPreset}
            onManualRender={handleManualRender}
            activeTab={activeTab}
            onActiveTabChange={setActiveTab}
          />
        </div>
      </div>

      {/* Brand Kit Dialog */}
      <BrandThemeDialog
        open={brandOpen}
        onOpenChange={setBrandOpen}
        theme={theme}
        awsConfigured={initialData.awsConfigured}
        onPreviewChange={setTheme}
        onSaved={setTheme}
      />

      {/* Test Send Dialog */}
      <TestSendDialog
        open={testSendOpen}
        onOpenChange={setTestSendOpen}
        subject={subject}
        spec={spec}
        theme={theme}
        sampleData={sampleData}
        awsConfigured={initialData.awsConfigured}
      />
    </div>
  );
}
