import type {
  SenderConfig,
  SequenceDefinition,
  SequenceStep,
  SubscriberMapping,
} from "@mailshot/shared";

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

  switch (step.type) {
    case "send": {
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
      break;
    }
    case "wait": {
      if (step.days !== undefined) lines.push(`${inner}days: ${step.days},`);
      if (step.hours !== undefined) lines.push(`${inner}hours: ${step.hours},`);
      if (step.minutes !== undefined) lines.push(`${inner}minutes: ${step.minutes},`);
      break;
    }
    case "condition": {
      lines.push(`${inner}check: ${quote(step.check)},`);
      switch (step.check) {
        case "subscriber_field_exists":
          lines.push(`${inner}field: ${quote(step.field)},`);
          break;
        case "subscriber_field_equals":
          lines.push(`${inner}field: ${quote(step.field)},`);
          lines.push(`${inner}value: ${quote(step.value)},`);
          break;
        case "has_been_sent":
          lines.push(`${inner}templateKey: ${quote(step.templateKey)},`);
          break;
        default: {
          const _exhaustive: never = step;
          return _exhaustive;
        }
      }
      lines.push(`${inner}then: ${formatSteps(step.then, level + 1)},`);
      if (step.else && step.else.length > 0) {
        lines.push(`${inner}else: ${formatSteps(step.else, level + 1)},`);
      }
      break;
    }
    case "choice": {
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
      break;
    }
    default: {
      const _exhaustive: never = step;
      return _exhaustive;
    }
  }

  return `${pad}{\n${lines.join("\n")}\n${pad}}`;
}

/**
 * Serialize a SequenceDefinition into clean, canonical TypeScript source for sequence.config.ts.
 * Browser-safe: uses no Node.js built-ins.
 */
export function generateCanonicalSequenceSource(def: SequenceDefinition): string {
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
