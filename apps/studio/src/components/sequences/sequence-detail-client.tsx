"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import type { SequenceDefinition, SequenceStep } from "@mailshot/shared";
import { ConfigViewer } from "./config-viewer";
import { FailuresTab } from "./failures-tab";
import { FlowCanvas } from "./flow-canvas";
import {
  appendStepToContainer,
  createDefaultStep,
  formatSequenceConfigSource,
} from "./sequence-helpers";
import { StepInspector } from "./step-inspector";
import { SubscribersTab } from "./subscribers-tab";
import type { InspectorSelection, SequenceDeployStatus, SequenceDetailResponse } from "./types";
import {
  Badge,
  Button,
  EmptyState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui";
import { formatNumber } from "@/lib/utils";

function statusBadge(status: SequenceDeployStatus) {
  switch (status) {
    case "deployed":
      return <Badge tone="success">Deployed</Badge>;
    case "local-only":
      return <Badge tone="accent">Local only</Badge>;
    case "deployed-only":
      return <Badge tone="neutral">Cloud only</Badge>;
  }
}

export interface SequenceDetailClientProps {
  initialData: SequenceDetailResponse;
}

export function SequenceDetailClient({ initialData }: SequenceDetailClientProps) {
  const [savedDefinition, setSavedDefinition] = React.useState<SequenceDefinition | null>(
    initialData.definition,
  );
  const [draft, setDraft] = React.useState<SequenceDefinition | null>(initialData.definition);
  const [subscribers, setSubscribers] = React.useState(initialData.subscribers);
  const [activeCount, setActiveCount] = React.useState(initialData.activeCount);
  const [wasNonCanonical, setWasNonCanonical] = React.useState(
    Boolean(initialData.local && !initialData.canonical),
  );
  const [saving, setSaving] = React.useState(false);
  const [selection, setSelection] = React.useState<InspectorSelection>({
    kind: "trigger",
    section: "trigger",
  });

  const readOnly = initialData.mode === "cloud" || !draft;

  const savedSerialized = React.useMemo(
    () => (savedDefinition ? JSON.stringify(savedDefinition) : ""),
    [savedDefinition],
  );
  const draftSerialized = React.useMemo(() => (draft ? JSON.stringify(draft) : ""), [draft]);

  const isDirty = Boolean(draft && savedDefinition && savedSerialized !== draftSerialized);

  const liveCanonicalSource = React.useMemo(
    () => (draft ? formatSequenceConfigSource(draft) : (initialData.rawSource ?? "")),
    [draft, initialData.rawSource],
  );

  const handleAddRootStep = React.useCallback(
    (type: SequenceStep["type"]) => {
      if (!draft || readOnly) return;
      const res = appendStepToContainer(draft, "steps", createDefaultStep(type, draft.id));
      setDraft(res.definition);
      setSelection({ kind: "step", path: res.newPath });
    },
    [draft, readOnly],
  );

  const handleDiscard = () => {
    setDraft(savedDefinition);
    setSelection({ kind: "trigger", section: "trigger" });
    toast("Discarded unsaved changes");
  };

  const handleSave = async () => {
    if (!draft || readOnly) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/sequences/${encodeURIComponent(initialData.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dir: initialData.local?.dir ?? initialData.id,
          definition: draft,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        definition?: SequenceDefinition;
      };
      if (!res.ok) {
        throw new Error(data.error || "Failed to save sequence.config.ts.");
      }
      const nextSaved = data.definition ?? draft;
      setSavedDefinition(nextSaved);
      setDraft(nextSaved);
      setWasNonCanonical(false);
      toast.success("Saved sequence.config.ts — run Deploy to push changes to AWS");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save workflow.");
    } finally {
      setSaving(false);
    }
  };

  const senderLabel = draft?.sender
    ? `${draft.sender.fromName || "Unnamed sender"} <${draft.sender.fromEmail || "unset"}>`
    : null;

  const configFilePath = `sequences/${initialData.local?.dir ?? initialData.id}/sequence.config.ts`;

  return (
    <div className="flex flex-col gap-6">
      {/* Breadcrumb */}
      <div>
        <Link
          href="/sequences"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-content-secondary hover:text-content-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
          Workflows
        </Link>
      </div>

      {/* Header */}
      <header className="flex flex-col gap-4 pb-6 hairline-b sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-semibold tracking-tight text-balance text-content-primary">
              {initialData.id}
            </h1>
            {statusBadge(initialData.status)}
            {draft?.transactional && <Badge tone="warning">Transactional</Badge>}
            {draft?.sender.captureReplies && <Badge tone="accent">Reply capture</Badge>}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-content-secondary">
            {senderLabel && (
              <span className="font-mono text-xs text-content-secondary">{senderLabel}</span>
            )}
            <span className="text-xs text-content-tertiary tabular-nums">
              {formatNumber(activeCount)} active {activeCount === 1 ? "subscriber" : "subscribers"}
            </span>
          </div>
        </div>

        {isDirty && !readOnly && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button variant="secondary" iconSide="left" disabled={saving} onClick={handleDiscard}>
              <RotateCcw className="size-3.5 shrink-0" aria-hidden="true" />
              Discard
            </Button>
            <Button
              variant="primary"
              iconSide="left"
              loading={saving}
              onClick={() => void handleSave()}
            >
              {!saving && <Save className="size-3.5 shrink-0" aria-hidden="true" />}
              Save workflow
            </Button>
          </div>
        )}
      </header>

      {/* Warnings / local error banners */}
      {initialData.local?.error && (
        <div
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
        >
          Could not evaluate local <code className="font-mono">sequence.config.ts</code>:{" "}
          {initialData.local.error}
        </div>
      )}

      {initialData.warnings.length > 0 && (
        <div
          role="status"
          className="flex flex-col gap-1 rounded-xl border border-warning/30 bg-warning-soft px-4 py-3 text-xs text-warning"
        >
          {initialData.warnings.map((warning, idx) => (
            <p key={idx}>{warning}</p>
          ))}
        </div>
      )}

      {/* Tabs */}
      <Tabs defaultValue="flow" className="flex flex-col gap-5">
        <TabsList>
          <TabsTrigger value="flow">Flow & editor</TabsTrigger>
          <TabsTrigger value="config">
            Config
            {isDirty && (
              <span className="size-1.5 rounded-full bg-accent" aria-label="Unsaved changes" />
            )}
          </TabsTrigger>
          <TabsTrigger value="subscribers">
            Active subscribers
            <span className="font-mono text-xs text-content-tertiary tabular-nums">
              {formatNumber(subscribers.length)}
            </span>
          </TabsTrigger>
          <TabsTrigger value="failures">
            Failures
            {initialData.failedExecutions.length > 0 && (
              <Badge tone="danger" className="ml-0.5 px-1.5 py-0 text-[11px]">
                {formatNumber(initialData.failedExecutions.length)}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="flow">
          {draft ? (
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
              <FlowCanvas
                definition={draft}
                funnel={initialData.funnel}
                selection={selection}
                onSelect={setSelection}
                onAddRootStep={handleAddRootStep}
                readOnly={readOnly}
                awsConfigured={initialData.awsConfigured}
              />
              <StepInspector
                definition={draft}
                selection={selection}
                readOnly={readOnly}
                onChange={setDraft}
                onSelect={setSelection}
              />
            </div>
          ) : (
            <EmptyState
              title="Workflow definition unavailable"
              description="This workflow does not have a readable local sequence.config.ts and could not be reconstructed from AWS Step Functions."
            />
          )}
        </TabsContent>

        <TabsContent value="config">
          {liveCanonicalSource ? (
            <ConfigViewer
              source={liveCanonicalSource}
              filePath={configFilePath}
              isDirty={isDirty}
              wasNonCanonical={wasNonCanonical}
            />
          ) : (
            <EmptyState
              title="No config source available"
              description="Open this project in local mode to generate and edit sequence.config.ts."
            />
          )}
        </TabsContent>

        <TabsContent value="subscribers">
          <SubscribersTab
            sequenceId={initialData.id}
            subscribers={subscribers}
            awsConfigured={initialData.awsConfigured}
            onStopped={(email) => {
              setSubscribers((prev) => prev.filter((s) => s.email !== email));
              setActiveCount((prev) => Math.max(0, prev - 1));
            }}
          />
        </TabsContent>

        <TabsContent value="failures">
          <FailuresTab
            failures={initialData.failedExecutions}
            awsConfigured={initialData.awsConfigured}
            stateMachineArn={initialData.deployed?.stateMachineArn}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
