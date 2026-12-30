"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Play, Rocket, Terminal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  InfoTooltip,
  Input,
  Label,
  PageHeader,
  Skeleton,
  type BadgeTone,
} from "@/components/ui";
import { formatFriendlyError, studioFetch } from "@/lib/errors";
import { cn } from "@/lib/utils";

type PipelineStepId = "validate" | "build" | "diff" | "deploy";
type AnyDeployStepId = PipelineStepId | "teardown";

interface DeployMetaResponse {
  mode: "local" | "cloud";
  projectDir: string | null;
  stackName: string | null;
  region: string;
  awsConfigured: boolean;
}

interface StepRunResult {
  ok: boolean;
  exitCode: number;
  step: AnyDeployStepId;
  command?: string;
  args?: string[];
  stdout: string;
  stderr: string;
  durationMs: number;
  error?: string;
}

interface StepState {
  status: "idle" | "running" | "passed" | "failed";
  result: StepRunResult | null;
  expanded: boolean;
}

const PIPELINE_STEPS: Array<{
  id: PipelineStepId;
  order: number;
  title: string;
  description: string;
  actionLabel: string;
}> = [
  {
    id: "validate",
    order: 1,
    title: "Validate",
    description: "Typecheck sequences, templates, and CDK infrastructure.",
    actionLabel: "Run validate",
  },
  {
    id: "build",
    order: 2,
    title: "Build",
    description: "Compile packages, email templates, and Lambda bundles.",
    actionLabel: "Run build",
  },
  {
    id: "diff",
    order: 3,
    title: "Diff",
    description: "Preview AWS CloudFormation changes before deploying.",
    actionLabel: "Run diff",
  },
  {
    id: "deploy",
    order: 4,
    title: "Deploy",
    description: "Apply the CloudFormation stack update to AWS.",
    actionLabel: "Deploy stack",
  },
];

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function getStatusBadge(status: StepState["status"]): {
  label: string;
  tone: BadgeTone;
} {
  switch (status) {
    case "running":
      return { label: "Running…", tone: "accent" };
    case "passed":
      return { label: "Passed", tone: "success" };
    case "failed":
      return { label: "Failed", tone: "danger" };
    default:
      return { label: "Idle", tone: "neutral" };
  }
}

function createInitialStepStates(): Record<AnyDeployStepId, StepState> {
  return {
    validate: { status: "idle", result: null, expanded: false },
    build: { status: "idle", result: null, expanded: false },
    diff: { status: "idle", result: null, expanded: false },
    deploy: { status: "idle", result: null, expanded: false },
    teardown: { status: "idle", result: null, expanded: false },
  };
}

export function DeployClient() {
  const [meta, setMeta] = React.useState<DeployMetaResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [steps, setSteps] =
    React.useState<Record<AnyDeployStepId, StepState>>(createInitialStepStates);
  const [runningStep, setRunningStep] = React.useState<AnyDeployStepId | null>(null);

  // Deploy confirmation dialog
  const [deployConfirmOpen, setDeployConfirmOpen] = React.useState(false);

  // Teardown confirmation dialog
  const [teardownOpen, setTeardownOpen] = React.useState(false);
  const [teardownInput, setTeardownInput] = React.useState("");

  const loadMeta = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const json = await studioFetch<DeployMetaResponse>(
        "/api/deploy",
        { cache: "no-store" },
        "inspect deploy environment",
      );
      setMeta(json);
    } catch (err) {
      const message = formatFriendlyError(err, "inspect deploy environment");
      setLoadError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const executeStep = async (step: AnyDeployStepId, confirmStackName?: string) => {
    const stepLabel = step.charAt(0).toUpperCase() + step.slice(1);
    const toastId = toast.loading(`Running ${step}…`);

    setRunningStep(step);
    setSteps((prev) => ({
      ...prev,
      [step]: {
        status: "running",
        result: null,
        expanded: true,
      },
    }));

    try {
      const json = await studioFetch<StepRunResult>(
        "/api/deploy",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            step,
            ...(confirmStackName ? { confirmStackName } : {}),
          }),
        },
        `run ${step}`,
      );

      const passed = Boolean(json.ok);
      const result: StepRunResult = {
        ok: passed,
        exitCode: json.exitCode ?? (passed ? 0 : 1),
        step,
        command: json.command,
        args: json.args,
        stdout: json.stdout ?? "",
        stderr: json.stderr ?? json.error ?? "",
        durationMs: json.durationMs ?? 0,
        error: json.error,
      };

      setSteps((prev) => ({
        ...prev,
        [step]: {
          status: passed ? "passed" : "failed",
          result,
          expanded: true,
        },
      }));

      if (passed) {
        toast.success(`${stepLabel} finished in ${formatDuration(result.durationMs)}.`, {
          id: toastId,
        });
      } else {
        toast.error(json.error ?? `${stepLabel} exited with code ${result.exitCode}.`, {
          id: toastId,
        });
      }
    } catch (err) {
      const message = formatFriendlyError(err, `run ${step}`);
      setSteps((prev) => ({
        ...prev,
        [step]: {
          status: "failed",
          result: {
            ok: false,
            exitCode: 1,
            step,
            stdout: "",
            stderr: message,
            durationMs: 0,
          },
          expanded: true,
        },
      }));
      toast.error(message, { id: toastId });
    } finally {
      setRunningStep(null);
    }
  };

  const toggleExpand = (step: AnyDeployStepId) => {
    setSteps((prev) => ({
      ...prev,
      [step]: { ...prev[step], expanded: !prev[step].expanded },
    }));
  };

  const diffReviewed = steps.diff.status === "passed";
  const isBusy = runningStep !== null;

  const headerInfo =
    meta?.mode === "local"
      ? "Run validation, builds, CloudFormation diffs, and stack deploys directly from your local Mailshot workspace."
      : "Infrastructure deploys run from your local Mailshot project or CI pipeline.";

  const activeLogSteps = (["validate", "build", "diff", "deploy", "teardown"] as const).filter(
    (id) => steps[id].status !== "idle",
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Deploy"
        info={headerInfo}
        badge={
          meta ? (
            <div className="flex items-center gap-1.5">
              {meta.stackName && <Badge tone="neutral">{meta.stackName}</Badge>}
              <Badge tone={meta.mode === "local" ? "accent" : "neutral"}>
                {meta.mode === "local" ? "Local pipeline" : "Cloud mode"}
              </Badge>
            </div>
          ) : undefined
        }
      />

      {loading && !meta ? (
        <div className="flex flex-col gap-6" aria-busy="true" aria-label="Loading deploy pipeline">
          <Skeleton className="h-11 w-full rounded-xl" />
          <div className="grid grid-cols-1 divide-y divide-border-subtle hairline-t hairline-b lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="flex flex-col gap-3 py-4 lg:px-5 lg:first:pl-0 lg:last:pr-0"
              >
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-8 w-full rounded-lg" />
              </div>
            ))}
          </div>
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      ) : !meta && loadError ? (
        <EmptyState
          title="Unable to inspect deploy environment"
          description={loadError}
          action={
            <Button variant="primary" loading={loading} onClick={() => void loadMeta()}>
              Try again
            </Button>
          }
        />
      ) : !meta || meta.mode !== "local" || !meta.projectDir ? (
        <EmptyState
          title="Infrastructure deploys run locally or in CI"
          description="This Studio instance is running in Cloud mode. Run pnpm studio in your local Mailshot repository (or trigger your CI workflow) to execute CDK diff and deploy."
          action={
            <Button variant="primary" asChild>
              <Link href="/broadcasts">Go to broadcasts</Link>
            </Button>
          }
          secondaryAction={
            <Button variant="secondary" asChild>
              <Link href="/settings">Inspect stack status</Link>
            </Button>
          }
        />
      ) : (
        <>
          {/* Borderless recessed workspace context strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-surface-sunken/75 px-4 py-3 text-xs">
            <div className="flex min-w-0 items-center gap-2">
              <Terminal className="size-4 shrink-0 text-content-tertiary" aria-hidden="true" />
              <span className="text-content-tertiary">Workspace</span>
              <span className="truncate font-medium text-content-primary">{meta.projectDir}</span>
            </div>
            <div className="flex items-center gap-4 text-content-secondary">
              <span>Region: {meta.region}</span>
              <span>Stack: {meta.stackName ?? "Unconfigured"}</span>
            </div>
          </div>

          {/* Horizontal 4-column hairline-divided pipeline strip directly on canvas */}
          <div className="grid grid-cols-1 divide-y divide-border-subtle hairline-t hairline-b lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {PIPELINE_STEPS.map((step) => {
              const state = steps[step.id];
              const badge = getStatusBadge(state.status);
              const isDeploy = step.id === "deploy";
              const deployLocked = isDeploy && !diffReviewed;

              return (
                <div
                  key={step.id}
                  className={cn(
                    "flex flex-col justify-between gap-4 py-4 transition-colors duration-150 lg:px-5 lg:first:pl-0 lg:last:pr-0",
                    state.status === "running" && "bg-accent-soft/25",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <h2 className="truncate text-sm font-semibold text-content-primary tabular-nums">
                        {step.order}. {step.title}
                      </h2>
                      <InfoTooltip content={step.description} label={`About ${step.title}`} />
                    </div>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                  </div>

                  <div className="flex flex-col gap-2">
                    {state.result && (
                      <p className="text-xs text-content-tertiary tabular-nums">
                        Exit {state.result.exitCode} in {formatDuration(state.result.durationMs)}
                      </p>
                    )}

                    {isDeploy ? (
                      <div className="flex flex-col gap-1.5">
                        <Button
                          variant="primary"
                          size="sm"
                          iconSide="left"
                          loading={state.status === "running"}
                          disabled={isBusy || deployLocked}
                          onClick={() => setDeployConfirmOpen(true)}
                          className="w-full"
                        >
                          {state.status !== "running" && (
                            <Rocket className="size-3.5 shrink-0" aria-hidden="true" />
                          )}
                          {step.actionLabel}
                        </Button>
                        {deployLocked && (
                          <p className="text-xs text-content-tertiary">
                            Run diff first to unlock deploy.
                          </p>
                        )}
                      </div>
                    ) : (
                      <Button
                        variant="secondary"
                        size="sm"
                        iconSide="left"
                        loading={state.status === "running"}
                        disabled={isBusy}
                        onClick={() => void executeStep(step.id)}
                        className="w-full"
                      >
                        {state.status !== "running" && (
                          <Play className="size-3.5 shrink-0" aria-hidden="true" />
                        )}
                        {step.actionLabel}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Terminal output inside borderless recessed well */}
          <section aria-label="Pipeline logs" className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold text-content-primary">Pipeline output</h2>
            <div className="rounded-xl bg-surface-sunken p-4">
              {activeLogSteps.length === 0 ? (
                <p className="py-4 text-sm text-content-secondary">
                  Run any pipeline step above to inspect its terminal output here.
                </p>
              ) : (
                <div className="divide-y divide-border-subtle">
                  {activeLogSteps.map((stepId) => {
                    const state = steps[stepId];
                    const badge = getStatusBadge(state.status);
                    const cmdLine = state.result?.command
                      ? [state.result.command, ...(state.result.args ?? [])].join(" ")
                      : stepId;
                    const combinedOutput = [
                      state.result?.stdout?.trimEnd(),
                      state.result?.stderr?.trimEnd(),
                    ]
                      .filter(Boolean)
                      .join("\n\n");

                    return (
                      <div key={stepId} className="py-2 first:pt-0 last:pb-0">
                        <button
                          type="button"
                          onClick={() => toggleExpand(stepId)}
                          aria-expanded={state.expanded}
                          className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-hover/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            {state.expanded ? (
                              <ChevronDown
                                className="size-4 shrink-0 text-content-tertiary"
                                aria-hidden="true"
                              />
                            ) : (
                              <ChevronRight
                                className="size-4 shrink-0 text-content-tertiary"
                                aria-hidden="true"
                              />
                            )}
                            <span className="text-sm font-medium capitalize text-content-primary">
                              {stepId}
                            </span>
                            <span className="hidden truncate text-xs text-content-tertiary sm:inline">
                              {cmdLine}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {state.result && (
                              <span className="text-xs text-content-tertiary tabular-nums">
                                {formatDuration(state.result.durationMs)}
                              </span>
                            )}
                            <Badge tone={badge.tone}>{badge.label}</Badge>
                          </div>
                        </button>

                        {state.expanded && (
                          <div className="mt-2 rounded-lg bg-surface-page p-4">
                            {state.status === "running" ? (
                              <p className="text-xs text-content-secondary">
                                Running {stepId}… waiting for process to finish.
                              </p>
                            ) : (
                              <pre className="max-h-96 overflow-auto font-mono text-xs leading-relaxed whitespace-pre-wrap text-content-primary">
                                {combinedOutput || "(no output)"}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Calm hairline-top danger section directly on canvas */}
          <section
            aria-label="Teardown stack"
            className="mt-2 flex flex-col gap-4 pt-6 hairline-t sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-col gap-1">
              <h2 className="text-base font-semibold text-danger">Teardown stack</h2>
              <p className="max-w-prose text-sm text-pretty text-content-secondary">
                Destroys the CloudFormation stack{" "}
                <span className="font-medium text-content-primary">
                  {meta.stackName ?? "(unconfigured)"}
                </span>{" "}
                and its AWS resources in {meta.region}. Active sequences will stop immediately.
              </p>
            </div>
            <Button
              variant="danger"
              size="md"
              iconSide="left"
              loading={steps.teardown.status === "running"}
              disabled={isBusy || !meta.stackName}
              onClick={() => {
                setTeardownInput("");
                setTeardownOpen(true);
              }}
            >
              {steps.teardown.status !== "running" && (
                <Trash2 className="size-4 shrink-0" aria-hidden="true" />
              )}
              Teardown stack
            </Button>
          </section>
        </>
      )}

      {/* Confirm Deploy Dialog */}
      <Dialog open={deployConfirmOpen} onOpenChange={setDeployConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Deploy Mailshot stack</DialogTitle>
            <DialogDescription>
              You have reviewed the CloudFormation diff. Deploy changes to{" "}
              <span className="font-medium text-content-primary">
                {meta?.stackName ?? "your stack"}
              </span>{" "}
              in {meta?.region}?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setDeployConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setDeployConfirmOpen(false);
                void executeStep("deploy");
              }}
            >
              Deploy stack
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Teardown Dialog */}
      <Dialog open={teardownOpen} onOpenChange={setTeardownOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm stack teardown</DialogTitle>
            <DialogDescription>
              This destroys the AWS CloudFormation stack{" "}
              <span className="font-medium text-content-primary">{meta?.stackName}</span>. Type the
              exact stack name below to confirm.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="teardown-confirm-stack" required>
              Stack name
            </Label>
            <Input
              id="teardown-confirm-stack"
              value={teardownInput}
              onChange={(e) => setTeardownInput(e.target.value)}
              placeholder={meta?.stackName ?? ""}
            />
          </div>

          <DialogFooter>
            <Button variant="secondary" onClick={() => setTeardownOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger-solid"
              disabled={!meta?.stackName || teardownInput !== meta.stackName}
              onClick={() => {
                const confirmedName = teardownInput;
                setTeardownOpen(false);
                void executeStep("teardown", confirmedName);
              }}
            >
              Teardown stack
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
