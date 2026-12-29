"use client";

import * as React from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type NodeProps,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Clock,
  GitBranch,
  GitFork,
  LogOut,
  Mail,
  Maximize2,
  Plus,
  Settings2,
  Zap,
} from "lucide-react";
import type { SequenceDefinition, SequenceStep, StepFunnelMetric } from "@mailshot/shared";
import {
  buildFlowGraph,
  type ChoiceNodeData,
  type ConditionNodeData,
  type EndNodeData,
  type SendNodeData,
  type TriggerNodeData,
  type WaitNodeData,
  type WorkflowFlowNode,
} from "./flow-graph";
import {
  formatConditionCheckLabel,
  formatConditionSummary,
  humanizeWait,
} from "./sequence-helpers";
import type { InspectorSelection } from "./types";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Switch,
  Tooltip,
} from "@/components/ui";
import { cn, formatNumber, formatPercent } from "@/lib/utils";

const handleClass =
  "!size-2 !border-0 !bg-border-strong transition-[background-color] duration-150 ease-out";

const TriggerNode = React.memo(function TriggerNode({ data }: NodeProps<WorkflowFlowNode>) {
  const d = data as TriggerNodeData;
  return (
    <div
      className={cn(
        "w-[288px] cursor-pointer rounded-xl border bg-surface-raised p-3.5 text-left shadow-raised",
        "transition-[border-color,box-shadow] duration-150 ease-out",
        d.selected
          ? "border-accent ring-2 ring-accent/25"
          : "border-border-subtle hover:border-border-strong",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
          <Zap className="size-3.5 shrink-0" aria-hidden="true" />
          EventBridge trigger
        </span>
        {d.transactional && <Badge tone="accent">Transactional</Badge>}
      </div>
      <p
        title={d.detailType}
        className="mt-1.5 truncate font-mono text-sm font-medium text-content-primary"
      >
        {d.detailType || "unset.event"}
      </p>
      <p className="mt-1 truncate font-mono text-xs text-content-tertiary">
        {d.emailPath} · {d.firstNamePath}
      </p>
      <Handle type="source" position={Position.Bottom} className={handleClass} />
    </div>
  );
});

const SendNode = React.memo(function SendNode({ data }: NodeProps<WorkflowFlowNode>) {
  const d = data as SendNodeData;
  const variants = d.step.variants;
  const isAbTest = Array.isArray(variants) && variants.length > 0;

  return (
    <div
      className={cn(
        isAbTest ? "w-[312px]" : "w-[288px]",
        "cursor-pointer rounded-xl border bg-surface-raised p-3.5 text-left shadow-raised",
        "transition-[border-color,box-shadow] duration-150 ease-out",
        d.selected
          ? "border-accent ring-2 ring-accent/25"
          : "border-border-subtle hover:border-border-strong",
      )}
    >
      <Handle type="target" position={Position.Top} className={handleClass} />

      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary">
          <Mail className="size-3.5 shrink-0 text-accent" aria-hidden="true" />
          {isAbTest ? "Send A/B test" : "Send email"}
        </span>
        {isAbTest && <Badge tone="accent">{variants.length} variants</Badge>}
      </div>

      {isAbTest ? (
        <div className="mt-2 flex flex-col gap-1.5">
          {variants.map((variant, idx) => {
            const metric = d.variantMetrics[idx] ?? null;
            const isLeader = d.showStats && d.leadingVariantIndex === idx;
            const label = String.fromCharCode(65 + idx);
            return (
              <div
                key={`${variant.templateKey}-${idx}`}
                className={cn(
                  "rounded-lg border px-2.5 py-1.5",
                  isLeader
                    ? "border-success/40 bg-success-soft/50"
                    : "border-border-subtle bg-surface-sunken",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono text-xs font-medium text-content-primary">
                    {label}: {variant.templateKey || "unset"}
                  </span>
                  {isLeader && <Badge tone="success">Leading</Badge>}
                </div>
                <p
                  title={variant.subject}
                  className="mt-0.5 truncate text-xs text-content-secondary"
                >
                  {variant.subject || "No subject"}
                </p>
                {d.showStats && (
                  <div className="mt-1 flex items-center gap-3 font-mono text-[11px] text-content-tertiary tabular-nums">
                    <span>{formatNumber(metric?.deliveries ?? 0)} del</span>
                    <span>{formatPercent(metric?.openRate ?? 0, { isRatio: true })} open</span>
                    <span>{formatPercent(metric?.clickRate ?? 0, { isRatio: true })} click</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <>
          <p
            title={d.step.templateKey}
            className="mt-1.5 truncate font-mono text-sm font-medium text-content-primary"
          >
            {d.step.templateKey || "unset-template"}
          </p>
          <p title={d.step.subject} className="mt-0.5 truncate text-xs text-content-secondary">
            {d.step.subject || "No subject"}
          </p>
          {d.showStats && (
            <div className="mt-2.5 grid grid-cols-3 gap-2 rounded-lg bg-surface-sunken px-2.5 py-1.5 ring-1 ring-inset ring-border-subtle">
              <div>
                <p className="text-[10px] font-medium text-content-tertiary">Delivered</p>
                <p className="font-mono text-xs font-medium text-content-primary tabular-nums">
                  {formatNumber(d.singleMetric?.deliveries ?? 0)}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-content-tertiary">Open</p>
                <p className="font-mono text-xs font-medium text-content-primary tabular-nums">
                  {formatPercent(d.singleMetric?.openRate ?? 0, { isRatio: true })}
                </p>
              </div>
              <div>
                <p className="text-[10px] font-medium text-content-tertiary">Click</p>
                <p className="font-mono text-xs font-medium text-content-primary tabular-nums">
                  {formatPercent(d.singleMetric?.clickRate ?? 0, { isRatio: true })}
                </p>
              </div>
            </div>
          )}
        </>
      )}

      <Handle type="source" position={Position.Bottom} className={handleClass} />
    </div>
  );
});

const WaitNode = React.memo(function WaitNode({ data }: NodeProps<WorkflowFlowNode>) {
  const d = data as WaitNodeData;
  return (
    <div
      className={cn(
        "w-[224px] cursor-pointer rounded-xl border bg-surface-sunken px-3.5 py-2.5 text-left",
        "transition-[border-color,box-shadow] duration-150 ease-out",
        d.selected
          ? "border-accent bg-surface-raised ring-2 ring-accent/25"
          : "border-border-subtle hover:border-border-strong",
      )}
    >
      <Handle type="target" position={Position.Top} className={handleClass} />
      <div className="flex items-center gap-2.5">
        <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-surface-raised text-content-secondary ring-1 ring-inset ring-border-subtle">
          <Clock className="size-3.5 shrink-0" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-content-tertiary">Wait delay</p>
          <p className="truncate text-sm font-medium text-content-primary tabular-nums">
            {humanizeWait(d.step)}
          </p>
        </div>
      </div>
      <Handle type="source" position={Position.Bottom} className={handleClass} />
    </div>
  );
});

const ConditionNode = React.memo(function ConditionNode({ data }: NodeProps<WorkflowFlowNode>) {
  const d = data as ConditionNodeData;
  return (
    <div
      className={cn(
        "w-[288px] cursor-pointer rounded-xl border bg-surface-raised p-3.5 text-left shadow-raised",
        "transition-[border-color,box-shadow] duration-150 ease-out",
        d.selected
          ? "border-accent ring-2 ring-accent/25"
          : "border-border-subtle hover:border-border-strong",
      )}
    >
      <Handle type="target" position={Position.Top} className={handleClass} />
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-warning">
          <GitBranch className="size-3.5 shrink-0" aria-hidden="true" />
          Condition check
        </span>
        <Badge tone="warning">{formatConditionCheckLabel(d.step.check)}</Badge>
      </div>
      <p
        title={formatConditionSummary(d.step)}
        className="mt-1.5 truncate font-mono text-xs font-medium text-content-primary"
      >
        {formatConditionSummary(d.step)}
      </p>
      <Handle type="source" position={Position.Bottom} className={handleClass} />
    </div>
  );
});

const ChoiceNode = React.memo(function ChoiceNode({ data }: NodeProps<WorkflowFlowNode>) {
  const d = data as ChoiceNodeData;
  return (
    <div
      className={cn(
        "w-[288px] cursor-pointer rounded-xl border bg-surface-raised p-3.5 text-left shadow-raised",
        "transition-[border-color,box-shadow] duration-150 ease-out",
        d.selected
          ? "border-accent ring-2 ring-accent/25"
          : "border-border-subtle hover:border-border-strong",
      )}
    >
      <Handle type="target" position={Position.Top} className={handleClass} />
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-accent">
          <GitFork className="size-3.5 shrink-0" aria-hidden="true" />
          Choice branch
        </span>
        <Badge tone="neutral">{d.step.branches.length} branches</Badge>
      </div>
      <p
        title={d.step.field}
        className="mt-1.5 truncate font-mono text-xs font-medium text-content-primary"
      >
        {d.step.field || "$.subscriber.attributes.plan"}
      </p>
      <Handle type="source" position={Position.Bottom} className={handleClass} />
    </div>
  );
});

const EndNode = React.memo(function EndNode({ data }: NodeProps<WorkflowFlowNode>) {
  const d = data as EndNodeData;
  return (
    <div className="flex h-[38px] w-[176px] items-center justify-center rounded-full border border-border-subtle bg-surface-sunken px-3 text-xs font-medium text-content-tertiary">
      <Handle type="target" position={Position.Top} className={handleClass} />
      <span>{d.stepCount === 0 ? "Add a first step" : "Sequence complete"}</span>
    </div>
  );
});

const nodeTypes: NodeTypes = {
  triggerNode: TriggerNode,
  sendNode: SendNode,
  waitNode: WaitNode,
  conditionNode: ConditionNode,
  choiceNode: ChoiceNode,
  endNode: EndNode,
};

export interface FlowCanvasProps {
  definition: SequenceDefinition;
  funnel: StepFunnelMetric[];
  selection: InspectorSelection;
  onSelect: (selection: InspectorSelection) => void;
  onAddRootStep: (type: SequenceStep["type"]) => void;
  readOnly: boolean;
  awsConfigured: boolean;
}

function FlowCanvasInner({
  definition,
  funnel,
  selection,
  onSelect,
  onAddRootStep,
  readOnly,
  awsConfigured,
}: FlowCanvasProps) {
  const { fitView } = useReactFlow();
  const [showStats, setShowStats] = React.useState(funnel.length > 0);

  const funnelByTemplate = React.useMemo(() => {
    const map: Record<string, StepFunnelMetric> = {};
    for (const metric of funnel) {
      map[metric.templateKey] = metric;
    }
    return map;
  }, [funnel]);

  const selectedNodeId = selection.kind === "trigger" ? "trigger" : selection.path;

  const { nodes, edges } = React.useMemo(
    () =>
      buildFlowGraph(definition, {
        funnelByTemplate,
        showStats,
        selectedNodeId,
      }),
    [definition, funnelByTemplate, showStats, selectedNodeId],
  );

  // Re-fit gently when node count changes
  const prevNodeCount = React.useRef(nodes.length);
  React.useEffect(() => {
    if (prevNodeCount.current !== nodes.length) {
      prevNodeCount.current = nodes.length;
      const frame = requestAnimationFrame(() => {
        void fitView({ padding: 0.2, duration: 180 });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [nodes.length, fitView]);

  const handleNodeClick = React.useCallback(
    (_event: React.MouseEvent, node: WorkflowFlowNode) => {
      if (node.id === "trigger") {
        onSelect({ kind: "trigger", section: "trigger" });
      } else if (node.id !== "end") {
        onSelect({ kind: "step", path: node.id });
      }
    },
    [onSelect],
  );

  const events = definition.events ?? [];
  const exitOn = definition.exitOn ?? [];

  return (
    <div className="flex flex-col gap-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-sunken px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {readOnly ? (
            <Tooltip content="Switch to local mode to add or edit workflow steps.">
              <span>
                <Button size="sm" variant="secondary" iconSide="left" disabled>
                  <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                  Add step
                </Button>
              </span>
            </Tooltip>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="secondary" iconSide="left">
                  <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                  Add step
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuItem onSelect={() => onAddRootStep("send")}>
                  <Mail className="size-4 shrink-0 text-accent" aria-hidden="true" />
                  Send email
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onAddRootStep("wait")}>
                  <Clock className="size-4 shrink-0 text-content-secondary" aria-hidden="true" />
                  Wait delay
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onAddRootStep("condition")}>
                  <GitBranch className="size-4 shrink-0 text-warning" aria-hidden="true" />
                  Condition check
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onAddRootStep("choice")}>
                  <GitFork className="size-4 shrink-0 text-accent" aria-hidden="true" />
                  Choice branch
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <Button
            size="sm"
            variant="secondary"
            iconSide="left"
            onClick={() => onSelect({ kind: "trigger", section: "trigger" })}
          >
            <Settings2 className="size-3.5 shrink-0" aria-hidden="true" />
            Edit trigger & sender
          </Button>

          <Button
            size="sm"
            variant="ghost"
            iconSide="left"
            onClick={() => void fitView({ padding: 0.2, duration: 180 })}
          >
            <Maximize2 className="size-3.5 shrink-0" aria-hidden="true" />
            Fit view
          </Button>
        </div>

        <div className="flex items-center gap-2.5">
          <Tooltip
            content={
              awsConfigured
                ? "Overlay live delivery, open, and click metrics on each Send step."
                : "Connect AWS stack credentials to display live delivery and engagement metrics."
            }
          >
            <label
              htmlFor="stats-overlay-switch"
              className="flex cursor-pointer items-center gap-2 text-xs font-medium text-content-secondary select-none"
            >
              <span>Stats overlay</span>
              <Switch
                id="stats-overlay-switch"
                checked={showStats}
                onCheckedChange={setShowStats}
              />
            </label>
          </Tooltip>
        </div>
      </div>

      {/* Canvas */}
      <div className="relative h-[560px] w-full overflow-hidden rounded-xl border border-border-subtle bg-surface-page">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodeClick={handleNodeClick}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          minZoom={0.35}
          maxZoom={1.6}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable
          proOptions={{ hideAttribution: true }}
          className="[&_.react-flow__controls]:!rounded-lg [&_.react-flow__controls]:!border [&_.react-flow__controls]:!border-border-subtle [&_.react-flow__controls]:!bg-surface-raised [&_.react-flow__controls]:!shadow-raised [&_.react-flow__controls-button]:!border-border-subtle [&_.react-flow__controls-button]:!bg-surface-raised [&_.react-flow__controls-button]:!text-content-secondary [&_.react-flow__controls-button:hover]:!bg-surface-hover [&_.react-flow__controls-button:hover]:!text-content-primary [&_.react-flow__controls-button_svg]:!fill-current"
        >
          <Background
            variant={BackgroundVariant.Dots}
            gap={20}
            size={1}
            color="var(--border-strong)"
          />
          <Controls showInteractive={false} position="bottom-left" />
        </ReactFlow>
      </div>

      {/* Side rail cards: Event emails & Exit events */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-sunken/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="size-4 shrink-0 text-accent" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-content-primary">Event emails</h3>
              <Badge tone="neutral">{events.length}</Badge>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onSelect({ kind: "trigger", section: "events" })}
            >
              {readOnly ? "View" : "Manage"}
            </Button>
          </div>
          <p className="text-xs text-pretty text-content-secondary">
            Fire-and-forget emails dispatched immediately when matching EventBridge events arrive.
          </p>
          {events.length === 0 ? (
            <p className="text-xs text-content-tertiary">
              No fire-and-forget event emails configured.
            </p>
          ) : (
            <ul role="list" className="flex flex-col gap-1.5">
              {events.map((ev, idx) => (
                <li key={`${ev.detailType}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => onSelect({ kind: "trigger", section: "events" })}
                    className="flex w-full cursor-pointer flex-col gap-0.5 rounded-lg border border-border-subtle bg-surface-raised px-3 py-2 text-left hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-mono text-xs font-medium text-accent">
                        {ev.detailType}
                      </span>
                      <span className="truncate font-mono text-[11px] text-content-tertiary">
                        {ev.templateKey}
                      </span>
                    </div>
                    <p className="truncate text-xs text-content-secondary">
                      {ev.subject || "No subject"}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-sunken/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <LogOut className="size-4 shrink-0 text-danger" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-content-primary">Exit events</h3>
              <Badge tone="neutral">{exitOn.length}</Badge>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onSelect({ kind: "trigger", section: "exit" })}
            >
              {readOnly ? "View" : "Manage"}
            </Button>
          </div>
          <p className="text-xs text-pretty text-content-secondary">
            Stops active executions for a subscriber immediately when any exit event fires.
          </p>
          {exitOn.length === 0 ? (
            <p className="text-xs text-content-tertiary">No exit events configured.</p>
          ) : (
            <ul role="list" className="flex flex-col gap-1.5">
              {exitOn.map((ex, idx) => (
                <li key={`${ex.detailType}-${idx}`}>
                  <button
                    type="button"
                    onClick={() => onSelect({ kind: "trigger", section: "exit" })}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-border-subtle bg-surface-raised px-3 py-2 text-left hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  >
                    <span className="truncate font-mono text-xs font-medium text-content-primary">
                      {ex.detailType}
                    </span>
                    <Badge tone="danger">Exits flow</Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export function FlowCanvas(props: FlowCanvasProps) {
  return (
    <ReactFlowProvider>
      <FlowCanvasInner {...props} />
    </ReactFlowProvider>
  );
}
