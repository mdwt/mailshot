import dagre from "@dagrejs/dagre";
import { MarkerType, type Edge, type Node } from "@xyflow/react";
import type {
  ChoiceStep,
  ConditionStep,
  SendStep,
  SequenceDefinition,
  SequenceStep,
  StepFunnelMetric,
  WaitStep,
} from "@mailshot/shared";

export interface TriggerNodeData extends Record<string, unknown> {
  kind: "trigger";
  detailType: string;
  emailPath: string;
  firstNamePath: string;
  attributesPath?: string;
  transactional?: boolean;
  selected: boolean;
}

export interface SendNodeData extends Record<string, unknown> {
  kind: "send";
  path: string;
  step: SendStep;
  showStats: boolean;
  singleMetric: StepFunnelMetric | null;
  variantMetrics: Array<StepFunnelMetric | null>;
  leadingVariantIndex: number | null;
  selected: boolean;
}

export interface WaitNodeData extends Record<string, unknown> {
  kind: "wait";
  path: string;
  step: WaitStep;
  selected: boolean;
}

export interface ConditionNodeData extends Record<string, unknown> {
  kind: "condition";
  path: string;
  step: ConditionStep;
  selected: boolean;
}

export interface ChoiceNodeData extends Record<string, unknown> {
  kind: "choice";
  path: string;
  step: ChoiceStep;
  selected: boolean;
}

export interface EndNodeData extends Record<string, unknown> {
  kind: "end";
  stepCount: number;
}

export type WorkflowFlowNodeData =
  | TriggerNodeData
  | SendNodeData
  | WaitNodeData
  | ConditionNodeData
  | ChoiceNodeData
  | EndNodeData;

export type WorkflowFlowNode = Node<WorkflowFlowNodeData>;

interface IncomingConnection {
  sourceId: string;
  label?: string;
  tone?: "accent" | "success" | "neutral";
}

const NODE_WIDTH = 288;

function findLeadingVariant(metrics: Array<StepFunnelMetric | null>): number | null {
  if (metrics.length < 2) return null;
  let bestIdx: number | null = null;
  let bestOpenRate = -1;
  let bestClickRate = -1;
  let bestDeliveries = 0;

  for (let i = 0; i < metrics.length; i += 1) {
    const m = metrics[i];
    if (!m || m.deliveries <= 0) continue;
    if (
      bestIdx === null ||
      m.openRate > bestOpenRate ||
      (m.openRate === bestOpenRate && m.clickRate > bestClickRate) ||
      (m.openRate === bestOpenRate &&
        m.clickRate === bestClickRate &&
        m.deliveries > bestDeliveries)
    ) {
      bestIdx = i;
      bestOpenRate = m.openRate;
      bestClickRate = m.clickRate;
      bestDeliveries = m.deliveries;
    }
  }

  return bestIdx;
}

function estimateNodeSize(node: WorkflowFlowNode): { width: number; height: number } {
  const data = node.data;
  switch (data.kind) {
    case "trigger":
      return { width: NODE_WIDTH, height: 100 };
    case "send": {
      const variants = data.step.variants;
      if (variants && variants.length > 0) {
        const rowHeight = data.showStats ? 68 : 48;
        return { width: NODE_WIDTH + 24, height: 52 + variants.length * rowHeight };
      }
      return { width: NODE_WIDTH, height: data.showStats ? 132 : 90 };
    }
    case "wait":
      return { width: 224, height: 64 };
    case "condition":
      return { width: NODE_WIDTH, height: 90 };
    case "choice":
      return { width: NODE_WIDTH, height: 90 };
    case "end":
      return { width: 176, height: 38 };
    default: {
      const _exhaustive: never = data;
      return _exhaustive;
    }
  }
}

function edgeColorForTone(tone?: "accent" | "success" | "neutral"): string {
  if (tone === "accent") return "var(--accent)";
  if (tone === "success") return "var(--success)";
  return "var(--border-strong)";
}

export function buildFlowGraph(
  definition: SequenceDefinition,
  options: {
    funnelByTemplate: Record<string, StepFunnelMetric>;
    showStats: boolean;
    selectedNodeId: string | null;
  },
): { nodes: WorkflowFlowNode[]; edges: Edge[] } {
  const nodes: WorkflowFlowNode[] = [];
  const edges: Edge[] = [];
  let edgeCounter = 0;

  const pushEdge = (conn: IncomingConnection, targetId: string) => {
    edgeCounter += 1;
    const stroke = edgeColorForTone(conn.tone);
    edges.push({
      id: `edge-${edgeCounter}-${conn.sourceId}-${targetId}`,
      source: conn.sourceId,
      target: targetId,
      type: "smoothstep",
      label: conn.label,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 14,
        height: 14,
        color: stroke,
      },
      style: {
        stroke,
        strokeWidth: 1.5,
      },
      labelStyle: {
        fill: "var(--content-secondary)",
        fontSize: 11,
        fontWeight: 500,
        fontFamily: "var(--font-sans)",
      },
      labelBgStyle: {
        fill: "var(--surface-page)",
        fillOpacity: 0.94,
        stroke: "var(--border-subtle)",
        strokeWidth: 1,
      },
      labelBgPadding: [6, 3],
      labelBgBorderRadius: 6,
    });
  };

  nodes.push({
    id: "trigger",
    type: "triggerNode",
    position: { x: 0, y: 0 },
    data: {
      kind: "trigger",
      detailType: definition.trigger.detailType,
      emailPath: definition.trigger.subscriberMapping.email,
      firstNamePath: definition.trigger.subscriberMapping.firstName,
      attributesPath: definition.trigger.subscriberMapping.attributes,
      transactional: definition.transactional,
      selected: options.selectedNodeId === "trigger",
    },
  });

  const walkSteps = (
    steps: SequenceStep[],
    containerPath: string,
    incoming: IncomingConnection[],
  ): IncomingConnection[] => {
    let current = incoming;

    for (let i = 0; i < steps.length; i += 1) {
      const step = steps[i]!;
      const path = `${containerPath}.${i}`;

      switch (step.type) {
        case "send": {
          const variants = step.variants ?? [];
          const variantMetrics = variants.map(
            (v) => options.funnelByTemplate[v.templateKey] ?? null,
          );
          const singleMetric = step.templateKey
            ? (options.funnelByTemplate[step.templateKey] ?? null)
            : null;

          nodes.push({
            id: path,
            type: "sendNode",
            position: { x: 0, y: 0 },
            data: {
              kind: "send",
              path,
              step,
              showStats: options.showStats,
              singleMetric,
              variantMetrics,
              leadingVariantIndex: options.showStats ? findLeadingVariant(variantMetrics) : null,
              selected: options.selectedNodeId === path,
            },
          });
          for (const conn of current) pushEdge(conn, path);
          current = [{ sourceId: path }];
          break;
        }
        case "wait": {
          nodes.push({
            id: path,
            type: "waitNode",
            position: { x: 0, y: 0 },
            data: {
              kind: "wait",
              path,
              step,
              selected: options.selectedNodeId === path,
            },
          });
          for (const conn of current) pushEdge(conn, path);
          current = [{ sourceId: path }];
          break;
        }
        case "condition": {
          nodes.push({
            id: path,
            type: "conditionNode",
            position: { x: 0, y: 0 },
            data: {
              kind: "condition",
              path,
              step,
              selected: options.selectedNodeId === path,
            },
          });
          for (const conn of current) pushEdge(conn, path);

          const nextLeaves: IncomingConnection[] = [];
          const yesIncoming: IncomingConnection[] = [
            { sourceId: path, label: "Yes", tone: "success" },
          ];
          if (step.then.length > 0) {
            nextLeaves.push(...walkSteps(step.then, `${path}.then`, yesIncoming));
          } else {
            nextLeaves.push(...yesIncoming);
          }

          const noIncoming: IncomingConnection[] = [
            { sourceId: path, label: "No", tone: "neutral" },
          ];
          if (step.else && step.else.length > 0) {
            nextLeaves.push(...walkSteps(step.else, `${path}.else`, noIncoming));
          } else {
            nextLeaves.push(...noIncoming);
          }

          current = nextLeaves;
          break;
        }
        case "choice": {
          nodes.push({
            id: path,
            type: "choiceNode",
            position: { x: 0, y: 0 },
            data: {
              kind: "choice",
              path,
              step,
              selected: options.selectedNodeId === path,
            },
          });
          for (const conn of current) pushEdge(conn, path);

          const nextLeaves: IncomingConnection[] = [];
          for (let bIdx = 0; bIdx < step.branches.length; bIdx += 1) {
            const branch = step.branches[bIdx]!;
            const label = branch.value ? `== "${branch.value}"` : `Branch ${bIdx + 1}`;
            const branchIncoming: IncomingConnection[] = [
              { sourceId: path, label, tone: "accent" },
            ];
            if (branch.steps.length > 0) {
              nextLeaves.push(...walkSteps(branch.steps, `${path}.branch.${bIdx}`, branchIncoming));
            } else {
              nextLeaves.push(...branchIncoming);
            }
          }

          const defaultIncoming: IncomingConnection[] = [
            { sourceId: path, label: "Default", tone: "neutral" },
          ];
          if (step.default && step.default.length > 0) {
            nextLeaves.push(...walkSteps(step.default, `${path}.default`, defaultIncoming));
          } else {
            nextLeaves.push(...defaultIncoming);
          }

          current = nextLeaves;
          break;
        }
        default: {
          const _exhaustive: never = step;
          return _exhaustive;
        }
      }
    }

    return current;
  };

  const finalLeaves = walkSteps(definition.steps, "steps", [{ sourceId: "trigger" }]);

  nodes.push({
    id: "end",
    type: "endNode",
    position: { x: 0, y: 0 },
    selectable: false,
    data: {
      kind: "end",
      stepCount: definition.steps.length,
    },
  });

  for (const leaf of finalLeaves) {
    pushEdge(leaf, "end");
  }

  const graph = new dagre.graphlib.Graph();
  graph.setDefaultEdgeLabel(() => ({}));
  graph.setGraph({
    rankdir: "TB",
    nodesep: 48,
    ranksep: 60,
    marginx: 32,
    marginy: 32,
  });

  const sizes = new Map<string, { width: number; height: number }>();
  for (const node of nodes) {
    const size = estimateNodeSize(node);
    sizes.set(node.id, size);
    graph.setNode(node.id, size);
  }

  for (const edge of edges) {
    graph.setEdge(edge.source, edge.target);
  }

  dagre.layout(graph);

  const positionedNodes: WorkflowFlowNode[] = nodes.map((node) => {
    const pos = graph.node(node.id);
    const size = sizes.get(node.id) ?? { width: NODE_WIDTH, height: 80 };
    return {
      ...node,
      position: {
        x: Math.round((pos?.x ?? 0) - size.width / 2),
        y: Math.round((pos?.y ?? 0) - size.height / 2),
      },
    };
  });

  return { nodes: positionedNodes, edges };
}
