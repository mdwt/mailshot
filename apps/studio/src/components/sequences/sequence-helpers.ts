import type {
  ChoiceStep,
  ConditionStep,
  SendStep,
  SenderConfig,
  SequenceDefinition,
  SequenceStep,
  SubscriberMapping,
  WaitStep,
} from "@mailshot/shared";

export const KEBAB_CASE_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSequenceId(id: string): boolean {
  return KEBAB_CASE_ID_REGEX.test(id);
}

/**
 * Recursively count all steps in a sequence (including nested condition and choice branches).
 */
export function countSequenceSteps(steps: SequenceStep[]): number {
  let total = 0;
  for (const step of steps) {
    total += 1;
    if (step.type === "condition") {
      total += countSequenceSteps(step.then);
      if (step.else) total += countSequenceSteps(step.else);
    } else if (step.type === "choice") {
      for (const branch of step.branches) {
        total += countSequenceSteps(branch.steps);
      }
      if (step.default) total += countSequenceSteps(step.default);
    }
  }
  return total;
}

/**
 * Humanize a WaitStep into a clean readable duration string (e.g. "2 days", "6 hours").
 */
export function humanizeWait(step: WaitStep): string {
  const parts: string[] = [];
  if (step.days && step.days > 0) {
    parts.push(`${step.days} ${step.days === 1 ? "day" : "days"}`);
  }
  if (step.hours && step.hours > 0) {
    parts.push(`${step.hours} ${step.hours === 1 ? "hour" : "hours"}`);
  }
  if (step.minutes && step.minutes > 0) {
    parts.push(`${step.minutes} ${step.minutes === 1 ? "minute" : "minutes"}`);
  }
  return parts.length > 0 ? parts.join(", ") : "0 minutes";
}

/**
 * Humanize a ConditionStep into a short summary label.
 */
export function formatConditionSummary(step: ConditionStep): string {
  if (step.check === "subscriber_field_equals") {
    return `${step.field || "field"} == "${step.value ?? ""}"`;
  }
  if (step.check === "subscriber_field_exists") {
    return `${step.field || "field"} exists`;
  }
  return `sent ${step.templateKey || "template"}`;
}

export function formatConditionCheckLabel(check: ConditionStep["check"]): string {
  switch (check) {
    case "subscriber_field_exists":
      return "Field exists";
    case "subscriber_field_equals":
      return "Field equals";
    case "has_been_sent":
      return "Template sent";
  }
}

export function createDefaultStep(type: SequenceStep["type"], sequenceId: string): SequenceStep {
  switch (type) {
    case "send":
      return {
        type: "send",
        templateKey: `${sequenceId}/new-email`,
        subject: "New email subject",
      } satisfies SendStep;
    case "wait":
      return {
        type: "wait",
        days: 2,
      } satisfies WaitStep;
    case "condition":
      return {
        type: "condition",
        check: "subscriber_field_exists",
        field: "upgradedAt",
        then: [],
      } satisfies ConditionStep;
    case "choice":
      return {
        type: "choice",
        field: "$.subscriber.attributes.plan",
        branches: [
          {
            value: "pro",
            steps: [],
          },
        ],
      } satisfies ChoiceStep;
  }
}

// ── Immutable nested step tree utilities ────────────────────────────────────
// Paths look like:
//   "steps.0"
//   "steps.2.then.0"
//   "steps.2.else.1"
//   "steps.3.branch.0.0"
//   "steps.3.default.0"
// Container paths look like:
//   "steps"
//   "steps.2.then"
//   "steps.2.else"
//   "steps.3.branch.0"
//   "steps.3.default"

function cloneDefinition(def: SequenceDefinition): SequenceDefinition {
  return JSON.parse(JSON.stringify(def)) as SequenceDefinition;
}

interface ResolvedList {
  list: SequenceStep[];
  index: number;
}

function resolveContainerList(root: SequenceStep[], containerPath: string): SequenceStep[] | null {
  const tokens = containerPath.split(".");
  if (tokens[0] !== "steps") return null;

  let currentList: SequenceStep[] = root;
  let i = 1;

  while (i < tokens.length) {
    const idx = Number(tokens[i]);
    if (!Number.isInteger(idx) || idx < 0 || idx >= currentList.length) {
      return null;
    }
    const step = currentList[idx]!;
    const branchType = tokens[i + 1];

    if (branchType === "then") {
      if (step.type !== "condition") return null;
      currentList = step.then;
      i += 2;
    } else if (branchType === "else") {
      if (step.type !== "condition") return null;
      if (!step.else) step.else = [];
      currentList = step.else;
      i += 2;
    } else if (branchType === "branch") {
      if (step.type !== "choice") return null;
      const bIdx = Number(tokens[i + 2]);
      if (!Number.isInteger(bIdx) || bIdx < 0 || bIdx >= step.branches.length) {
        return null;
      }
      currentList = step.branches[bIdx]!.steps;
      i += 3;
    } else if (branchType === "default") {
      if (step.type !== "choice") return null;
      if (!step.default) step.default = [];
      currentList = step.default;
      i += 2;
    } else {
      return null;
    }
  }

  return currentList;
}

function resolveStepLocation(root: SequenceStep[], stepPath: string): ResolvedList | null {
  const lastDot = stepPath.lastIndexOf(".");
  if (lastDot === -1) return null;
  const containerPath = stepPath.slice(0, lastDot);
  const index = Number(stepPath.slice(lastDot + 1));
  if (!Number.isInteger(index) || index < 0) return null;

  const list = resolveContainerList(root, containerPath);
  if (!list || index >= list.length) return null;

  return { list, index };
}

export function getStepAtPath(
  def: SequenceDefinition,
  stepPath: string,
): { step: SequenceStep; index: number; siblingCount: number; containerPath: string } | null {
  const lastDot = stepPath.lastIndexOf(".");
  if (lastDot === -1) return null;
  const containerPath = stepPath.slice(0, lastDot);
  const index = Number(stepPath.slice(lastDot + 1));
  if (!Number.isInteger(index) || index < 0) return null;

  // Non-mutating read on a traversal
  const tokens = containerPath.split(".");
  if (tokens[0] !== "steps") return null;
  let list: SequenceStep[] = def.steps;
  let i = 1;
  while (i < tokens.length) {
    const idx = Number(tokens[i]);
    if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return null;
    const step = list[idx]!;
    const branchType = tokens[i + 1];
    if (branchType === "then") {
      if (step.type !== "condition") return null;
      list = step.then;
      i += 2;
    } else if (branchType === "else") {
      if (step.type !== "condition") return null;
      list = step.else ?? [];
      i += 2;
    } else if (branchType === "branch") {
      if (step.type !== "choice") return null;
      const bIdx = Number(tokens[i + 2]);
      if (!Number.isInteger(bIdx) || bIdx < 0 || bIdx >= step.branches.length) {
        return null;
      }
      list = step.branches[bIdx]!.steps;
      i += 3;
    } else if (branchType === "default") {
      if (step.type !== "choice") return null;
      list = step.default ?? [];
      i += 2;
    } else {
      return null;
    }
  }

  if (index >= list.length) return null;
  return {
    step: list[index]!,
    index,
    siblingCount: list.length,
    containerPath,
  };
}

export function updateStepAtPath(
  def: SequenceDefinition,
  stepPath: string,
  updater: (step: SequenceStep) => SequenceStep,
): SequenceDefinition {
  const next = cloneDefinition(def);
  const loc = resolveStepLocation(next.steps, stepPath);
  if (!loc) return def;
  loc.list[loc.index] = updater(loc.list[loc.index]!);
  return next;
}

export function deleteStepAtPath(def: SequenceDefinition, stepPath: string): SequenceDefinition {
  const next = cloneDefinition(def);
  const loc = resolveStepLocation(next.steps, stepPath);
  if (!loc) return def;
  loc.list.splice(loc.index, 1);
  return next;
}

export function moveStepAtPath(
  def: SequenceDefinition,
  stepPath: string,
  direction: "up" | "down",
): { definition: SequenceDefinition; nextPath: string } {
  const next = cloneDefinition(def);
  const loc = resolveStepLocation(next.steps, stepPath);
  if (!loc) return { definition: def, nextPath: stepPath };

  const targetIdx = direction === "up" ? loc.index - 1 : loc.index + 1;
  if (targetIdx < 0 || targetIdx >= loc.list.length) {
    return { definition: def, nextPath: stepPath };
  }

  const [item] = loc.list.splice(loc.index, 1);
  loc.list.splice(targetIdx, 0, item!);

  const containerPath = stepPath.slice(0, stepPath.lastIndexOf("."));
  return {
    definition: next,
    nextPath: `${containerPath}.${targetIdx}`,
  };
}

export function appendStepToContainer(
  def: SequenceDefinition,
  containerPath: string,
  step: SequenceStep,
): { definition: SequenceDefinition; newPath: string } {
  const next = cloneDefinition(def);
  const list = resolveContainerList(next.steps, containerPath);
  if (!list) return { definition: def, newPath: "steps.0" };
  list.push(step);
  return {
    definition: next,
    newPath: `${containerPath}.${list.length - 1}`,
  };
}

// ── Browser-safe canonical sequence.config.ts generator ─────────────────────
// Mirrors apps/studio/src/lib/local-project.ts generateCanonicalSequenceSource
// byte-for-byte without importing Node built-ins.

function quote(value: string): string {
  return JSON.stringify(value);
}

function indent(level: number): string {
  return "  ".repeat(level);
}

function formatSender(sender: SenderConfig, level: number): string {
  const pad = indent(level);
  const inner = indent(level + 1);
  const lines: string[] = [
    `${inner}fromEmail: ${quote(sender.fromEmail)},`,
    `${inner}fromName: ${quote(sender.fromName)},`,
  ];
  if (sender.replyToEmail !== undefined) {
    lines.push(`${inner}replyToEmail: ${quote(sender.replyToEmail)},`);
  }
  if (sender.captureReplies !== undefined) {
    lines.push(`${inner}captureReplies: ${String(sender.captureReplies)},`);
  }
  if (sender.forwardRepliesTo !== undefined) {
    lines.push(`${inner}forwardRepliesTo: ${quote(sender.forwardRepliesTo)},`);
  }
  if (sender.listUnsubscribe !== undefined) {
    lines.push(`${inner}listUnsubscribe: ${String(sender.listUnsubscribe)},`);
  }
  return `{\n${lines.join("\n")}\n${pad}}`;
}

function formatMapping(mapping: SubscriberMapping, level: number): string {
  const pad = indent(level);
  const inner = indent(level + 1);
  const lines: string[] = [
    `${inner}email: ${quote(mapping.email)},`,
    `${inner}firstName: ${quote(mapping.firstName)},`,
  ];
  if (mapping.attributes !== undefined) {
    lines.push(`${inner}attributes: ${quote(mapping.attributes)},`);
  }
  return `{\n${lines.join("\n")}\n${pad}}`;
}

function formatSteps(steps: SequenceStep[], level: number): string {
  if (steps.length === 0) return "[]";
  const pad = indent(level);
  const items = steps.map((step) => formatStep(step, level + 1));
  return `[\n${items.join(",\n")},\n${pad}]`;
}

function formatStep(step: SequenceStep, level: number): string {
  const pad = indent(level);
  const inner = indent(level + 1);
  const lines: string[] = [`${inner}type: ${quote(step.type)},`];

  if (step.type === "send") {
    if (step.variants && step.variants.length > 0) {
      const variantLines = step.variants.map(
        (v) =>
          `${indent(level + 2)}{ templateKey: ${quote(v.templateKey)}, subject: ${quote(v.subject)} }`,
      );
      lines.push(`${inner}variants: [\n${variantLines.join(",\n")},\n${inner}],`);
    } else {
      if (step.templateKey !== undefined) {
        lines.push(`${inner}templateKey: ${quote(step.templateKey)},`);
      }
      if (step.subject !== undefined) {
        lines.push(`${inner}subject: ${quote(step.subject)},`);
      }
    }
  } else if (step.type === "wait") {
    if (step.days !== undefined) lines.push(`${inner}days: ${step.days},`);
    if (step.hours !== undefined) lines.push(`${inner}hours: ${step.hours},`);
    if (step.minutes !== undefined) lines.push(`${inner}minutes: ${step.minutes},`);
  } else if (step.type === "condition") {
    lines.push(`${inner}check: ${quote(step.check)},`);
    if (step.field !== undefined) lines.push(`${inner}field: ${quote(step.field)},`);
    if (step.value !== undefined) lines.push(`${inner}value: ${quote(step.value)},`);
    if (step.templateKey !== undefined) {
      lines.push(`${inner}templateKey: ${quote(step.templateKey)},`);
    }
    lines.push(`${inner}then: ${formatSteps(step.then, level + 1)},`);
    if (step.else && step.else.length > 0) {
      lines.push(`${inner}else: ${formatSteps(step.else, level + 1)},`);
    }
  } else if (step.type === "choice") {
    lines.push(`${inner}field: ${quote(step.field)},`);
    const branchItems = step.branches.map((branch) => {
      const bPad = indent(level + 2);
      const bInner = indent(level + 3);
      return `${bPad}{\n${bInner}value: ${quote(branch.value)},\n${bInner}steps: ${formatSteps(branch.steps, level + 3)},\n${bPad}}`;
    });
    lines.push(`${inner}branches: [\n${branchItems.join(",\n")},\n${inner}],`);
    if (step.default && step.default.length > 0) {
      lines.push(`${inner}default: ${formatSteps(step.default, level + 1)},`);
    }
  }

  return `${pad}{\n${lines.join("\n")}\n${pad}}`;
}

export function formatSequenceConfigSource(def: SequenceDefinition): string {
  const fields: string[] = [`  id,`, `  sender: ${formatSender(def.sender, 1)},`];

  if (def.transactional !== undefined) {
    fields.push(`  transactional: ${String(def.transactional)},`);
  }

  fields.push(
    `  trigger: {\n    detailType: ${quote(def.trigger.detailType)},\n    subscriberMapping: ${formatMapping(def.trigger.subscriberMapping, 2)},\n  },`,
  );
  fields.push(`  timeoutMinutes: ${def.timeoutMinutes},`);
  fields.push(`  steps: ${formatSteps(def.steps, 1)},`);

  if (def.events && def.events.length > 0) {
    const eventItems = def.events.map((ev) => {
      const evLines = [
        `      detailType: ${quote(ev.detailType)},`,
        `      templateKey: ${quote(ev.templateKey)},`,
        `      subject: ${quote(ev.subject)},`,
      ];
      if (ev.subscriberMapping) {
        evLines.push(`      subscriberMapping: ${formatMapping(ev.subscriberMapping, 3)},`);
      }
      return `    {\n${evLines.join("\n")}\n    }`;
    });
    fields.push(`  events: [\n${eventItems.join(",\n")},\n  ],`);
  }

  if (def.exitOn && def.exitOn.length > 0) {
    const exitItems = def.exitOn.map((ex) => {
      const exLines = [`      detailType: ${quote(ex.detailType)},`];
      if (ex.subscriberMapping) {
        exLines.push(`      subscriberMapping: ${formatMapping(ex.subscriberMapping, 3)},`);
      }
      return `    {\n${exLines.join("\n")}\n    }`;
    });
    fields.push(`  exitOn: [\n${exitItems.join(",\n")},\n  ],`);
  }

  return [
    `import type { SequenceDefinition } from "@mailshot/shared";`,
    ``,
    `const id = ${quote(def.id)};`,
    ``,
    `const sequence: SequenceDefinition = {`,
    ...fields,
    `};`,
    ``,
    `export default sequence;`,
    ``,
  ].join("\n");
}
