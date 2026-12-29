"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from "lucide-react";
import type {
  ChoiceStep,
  ConditionStep,
  EventEmail,
  ExitEvent,
  SendStep,
  SendVariant,
  SequenceDefinition,
  SequenceStep,
  WaitStep,
} from "@mailshot/shared";
import {
  appendStepToContainer,
  createDefaultStep,
  deleteStepAtPath,
  getStepAtPath,
  humanizeWait,
  moveStepAtPath,
  updateStepAtPath,
} from "./sequence-helpers";
import type { InspectorSelection } from "./types";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "@/components/ui";

export interface StepInspectorProps {
  definition: SequenceDefinition;
  selection: InspectorSelection;
  readOnly: boolean;
  onChange: (next: SequenceDefinition) => void;
  onSelect: (selection: InspectorSelection) => void;
}

function stepShortLabel(step: SequenceStep): string {
  switch (step.type) {
    case "send":
      if (step.variants && step.variants.length > 0) {
        return `A/B test (${step.variants.length} variants)`;
      }
      return step.templateKey || "Send email";
    case "wait":
      return `Wait ${humanizeWait(step)}`;
    case "condition":
      return `If ${step.field || step.templateKey || step.check}`;
    case "choice":
      return `Choice (${step.branches.length})`;
  }
}

function BranchStepList({
  title,
  steps,
  containerPath,
  sequenceId,
  readOnly,
  onSelectPath,
  onAddStep,
}: {
  title: string;
  steps: SequenceStep[];
  containerPath: string;
  sequenceId: string;
  readOnly: boolean;
  onSelectPath: (path: string) => void;
  onAddStep: (containerPath: string, step: SequenceStep) => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-sunken p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-content-secondary">{title}</span>
        {!readOnly && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost" iconSide="left">
                <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                Add step
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onSelect={() => onAddStep(containerPath, createDefaultStep("send", sequenceId))}
              >
                Send email
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => onAddStep(containerPath, createDefaultStep("wait", sequenceId))}
              >
                Wait delay
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  onAddStep(containerPath, createDefaultStep("condition", sequenceId))
                }
              >
                Condition check
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => onAddStep(containerPath, createDefaultStep("choice", sequenceId))}
              >
                Choice branch
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {steps.length === 0 ? (
        <p className="text-xs text-content-tertiary">No steps in this branch.</p>
      ) : (
        <ul role="list" className="flex flex-col gap-1">
          {steps.map((child, idx) => {
            const childPath = `${containerPath}.${idx}`;
            return (
              <li key={childPath}>
                <button
                  type="button"
                  onClick={() => onSelectPath(childPath)}
                  className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border-subtle bg-surface-raised px-2.5 py-1.5 text-left text-xs text-content-primary hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <span className="truncate font-mono">{stepShortLabel(child)}</span>
                  <Badge tone="neutral">{child.type}</Badge>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function TriggerSenderInspector({
  definition,
  readOnly,
  onChange,
}: {
  definition: SequenceDefinition;
  readOnly: boolean;
  onChange: (next: SequenceDefinition) => void;
}) {
  const updateSender = (patch: Partial<SequenceDefinition["sender"]>) => {
    onChange({
      ...definition,
      sender: { ...definition.sender, ...patch },
    });
  };

  const updateTrigger = (patch: Partial<SequenceDefinition["trigger"]>) => {
    onChange({
      ...definition,
      trigger: { ...definition.trigger, ...patch },
    });
  };

  const updateMapping = (patch: Partial<SequenceDefinition["trigger"]["subscriberMapping"]>) => {
    onChange({
      ...definition,
      trigger: {
        ...definition.trigger,
        subscriberMapping: {
          ...definition.trigger.subscriberMapping,
          ...patch,
        },
      },
    });
  };

  const events = definition.events ?? [];
  const exitOn = definition.exitOn ?? [];

  const updateEvents = (nextEvents: EventEmail[]) => {
    const next = { ...definition };
    if (nextEvents.length > 0) next.events = nextEvents;
    else delete next.events;
    onChange(next);
  };

  const updateExitOn = (nextExit: ExitEvent[]) => {
    const next = { ...definition };
    if (nextExit.length > 0) next.exitOn = nextExit;
    else delete next.exitOn;
    onChange(next);
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="text-sm font-semibold text-content-primary">Trigger & sender</h2>
        <p className="mt-1 text-xs text-pretty text-content-secondary">
          Configure the EventBridge entry event, subscriber mapping, sender identity, and
          side-channel rules.
        </p>
      </div>

      {/* Trigger */}
      <fieldset disabled={readOnly} className="flex flex-col gap-3">
        <legend className="text-xs font-semibold tracking-wide text-content-tertiary uppercase">
          Trigger
        </legend>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="trigger-detail-type" required>
            Event detail type
          </Label>
          <Input
            id="trigger-detail-type"
            className="font-mono"
            value={definition.trigger.detailType}
            placeholder="user.signed_up"
            onChange={(e) => updateTrigger({ detailType: e.target.value })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="map-email" required hint="JSONPath">
            Email path
          </Label>
          <Input
            id="map-email"
            className="font-mono"
            value={definition.trigger.subscriberMapping.email}
            placeholder="$.detail.email"
            onChange={(e) => updateMapping({ email: e.target.value })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="map-first-name" required hint="JSONPath">
            First name path
          </Label>
          <Input
            id="map-first-name"
            className="font-mono"
            value={definition.trigger.subscriberMapping.firstName}
            placeholder="$.detail.firstName"
            onChange={(e) => updateMapping({ firstName: e.target.value })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="map-attributes" hint="Optional JSONPath">
            Attributes path
          </Label>
          <Input
            id="map-attributes"
            className="font-mono"
            value={definition.trigger.subscriberMapping.attributes ?? ""}
            placeholder="$.detail"
            onChange={(e) =>
              updateMapping({
                attributes: e.target.value.trim() ? e.target.value : undefined,
              })
            }
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="timeout-minutes" hint="Minutes">
            Execution timeout
          </Label>
          <Input
            id="timeout-minutes"
            type="number"
            min={1}
            className="font-mono tabular-nums"
            value={definition.timeoutMinutes}
            onChange={(e) => {
              const num = Number(e.target.value);
              if (Number.isFinite(num) && num > 0) {
                onChange({ ...definition, timeoutMinutes: Math.round(num) });
              }
            }}
          />
        </div>
      </fieldset>

      {/* Sender */}
      <fieldset disabled={readOnly} className="flex flex-col gap-3 pt-4 hairline-t">
        <legend className="text-xs font-semibold tracking-wide text-content-tertiary uppercase">
          Sender & compliance
        </legend>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sender-from-name" required>
            From name
          </Label>
          <Input
            id="sender-from-name"
            value={definition.sender.fromName}
            placeholder="Acme Team"
            onChange={(e) => updateSender({ fromName: e.target.value })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sender-from-email" required>
            From email
          </Label>
          <Input
            id="sender-from-email"
            type="email"
            className="font-mono"
            value={definition.sender.fromEmail}
            placeholder="hello@example.com"
            onChange={(e) => updateSender({ fromEmail: e.target.value })}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sender-reply-to" hint="Optional">
            Reply-to email
          </Label>
          <Input
            id="sender-reply-to"
            type="email"
            className="font-mono"
            value={definition.sender.replyToEmail ?? ""}
            placeholder="replies@example.com"
            onChange={(e) =>
              updateSender({
                replyToEmail: e.target.value.trim() ? e.target.value : undefined,
              })
            }
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="min-w-0">
            <Label htmlFor="seq-transactional">Transactional</Label>
            <p className="text-xs text-content-tertiary">
              Bypasses marketing unsubscribes and omits List-Unsubscribe.
            </p>
          </div>
          <Switch
            id="seq-transactional"
            disabled={readOnly}
            checked={Boolean(definition.transactional)}
            onCheckedChange={(checked) =>
              onChange({
                ...definition,
                transactional: checked ? true : undefined,
              })
            }
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <Label htmlFor="seq-list-unsub">List-Unsubscribe header</Label>
            <p className="text-xs text-content-tertiary">
              Enabled by default for marketing sequences.
            </p>
          </div>
          <Switch
            id="seq-list-unsub"
            disabled={readOnly}
            checked={definition.sender.listUnsubscribe !== false}
            onCheckedChange={(checked) =>
              updateSender({
                listUnsubscribe: checked ? undefined : false,
              })
            }
          />
        </div>

        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <Label htmlFor="seq-capture-replies">Capture replies</Label>
            <p className="text-xs text-content-tertiary">
              Creates an SES receipt rule for the reply-to address.
            </p>
          </div>
          <Switch
            id="seq-capture-replies"
            disabled={readOnly}
            checked={Boolean(definition.sender.captureReplies)}
            onCheckedChange={(checked) =>
              updateSender({
                captureReplies: checked ? true : undefined,
                forwardRepliesTo: checked ? definition.sender.forwardRepliesTo : undefined,
              })
            }
          />
        </div>

        {definition.sender.captureReplies && (
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="sender-forward-replies" hint="Optional">
              Forward replies to
            </Label>
            <Input
              id="sender-forward-replies"
              type="email"
              className="font-mono"
              value={definition.sender.forwardRepliesTo ?? ""}
              placeholder="founders@example.com"
              onChange={(e) =>
                updateSender({
                  forwardRepliesTo: e.target.value.trim() ? e.target.value : undefined,
                })
              }
            />
          </div>
        )}
      </fieldset>

      {/* Fire-and-forget event emails */}
      <div className="flex flex-col gap-3 pt-4 hairline-t">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-wide text-content-tertiary uppercase">
            Event emails ({events.length})
          </span>
          {!readOnly && (
            <Button
              size="sm"
              variant="ghost"
              iconSide="left"
              onClick={() =>
                updateEvents([
                  ...events,
                  {
                    detailType: `${definition.id}.event`,
                    templateKey: `${definition.id}/event-email`,
                    subject: "Event notification",
                  },
                ])
              }
            >
              <Plus className="size-3.5 shrink-0" aria-hidden="true" />
              Add event
            </Button>
          )}
        </div>

        {events.map((ev, idx) => (
          <div
            key={idx}
            className="flex flex-col gap-2 rounded-lg border border-border-subtle bg-surface-sunken p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-content-secondary">Event #{idx + 1}</span>
              {!readOnly && (
                <Button
                  size="sm"
                  variant="ghost"
                  iconOnly
                  aria-label={`Remove event email ${idx + 1}`}
                  onClick={() => updateEvents(events.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="size-3.5 shrink-0 text-danger" aria-hidden="true" />
                </Button>
              )}
            </div>
            <Input
              disabled={readOnly}
              className="font-mono"
              value={ev.detailType}
              placeholder="invoice.paid"
              aria-label="Event detailType"
              onChange={(e) =>
                updateEvents(
                  events.map((item, i) =>
                    i === idx ? { ...item, detailType: e.target.value } : item,
                  ),
                )
              }
            />
            <Input
              disabled={readOnly}
              className="font-mono"
              value={ev.templateKey}
              placeholder={`${definition.id}/receipt`}
              aria-label="Event templateKey"
              onChange={(e) =>
                updateEvents(
                  events.map((item, i) =>
                    i === idx ? { ...item, templateKey: e.target.value } : item,
                  ),
                )
              }
            />
            <Input
              disabled={readOnly}
              value={ev.subject}
              placeholder="Subject line"
              aria-label="Event subject"
              onChange={(e) =>
                updateEvents(
                  events.map((item, i) =>
                    i === idx ? { ...item, subject: e.target.value } : item,
                  ),
                )
              }
            />
          </div>
        ))}
      </div>

      {/* Exit events */}
      <div className="flex flex-col gap-3 pt-4 hairline-t">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-wide text-content-tertiary uppercase">
            Exit events ({exitOn.length})
          </span>
          {!readOnly && (
            <Button
              size="sm"
              variant="ghost"
              iconSide="left"
              onClick={() => updateExitOn([...exitOn, { detailType: "subscription.activated" }])}
            >
              <Plus className="size-3.5 shrink-0" aria-hidden="true" />
              Add exit
            </Button>
          )}
        </div>

        {exitOn.map((ex, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <Input
                disabled={readOnly}
                className="font-mono"
                value={ex.detailType}
                placeholder="user.upgraded"
                aria-label={`Exit event ${idx + 1} detailType`}
                onChange={(e) =>
                  updateExitOn(
                    exitOn.map((item, i) =>
                      i === idx ? { ...item, detailType: e.target.value } : item,
                    ),
                  )
                }
              />
            </div>
            {!readOnly && (
              <Button
                size="sm"
                variant="ghost"
                iconOnly
                aria-label={`Remove exit event ${idx + 1}`}
                onClick={() => updateExitOn(exitOn.filter((_, i) => i !== idx))}
              >
                <Trash2 className="size-3.5 shrink-0 text-danger" aria-hidden="true" />
              </Button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function SendStepInspector({
  step,
  sequenceId,
  readOnly,
  onUpdate,
}: {
  step: SendStep;
  sequenceId: string;
  readOnly: boolean;
  onUpdate: (next: SendStep) => void;
}) {
  const isVariants = Array.isArray(step.variants) && step.variants.length > 0;

  const toggleMode = (useVariants: boolean) => {
    if (useVariants) {
      const baseKey = step.templateKey || `${sequenceId}/welcome`;
      const baseSubject = step.subject || "Welcome";
      onUpdate({
        type: "send",
        variants: [
          { templateKey: `${baseKey}-a`, subject: baseSubject },
          { templateKey: `${baseKey}-b`, subject: `${baseSubject} (variant B)` },
        ],
      });
    } else {
      const first = step.variants?.[0];
      onUpdate({
        type: "send",
        templateKey: first?.templateKey || `${sequenceId}/welcome`,
        subject: first?.subject || "Welcome",
      });
    }
  };

  const updateVariants = (variants: SendVariant[]) => {
    onUpdate({
      type: "send",
      variants,
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface-sunken px-3 py-2.5">
        <div>
          <p className="text-xs font-medium text-content-primary">A/B variant test</p>
          <p className="text-[11px] text-content-tertiary">
            Split deliveries randomly across 2 or more variants.
          </p>
        </div>
        <Switch
          disabled={readOnly}
          checked={isVariants}
          onCheckedChange={toggleMode}
          aria-label="Enable A/B variants"
        />
      </div>

      {isVariants ? (
        <div className="flex flex-col gap-3">
          {(step.variants ?? []).map((variant, idx) => {
            const letter = String.fromCharCode(65 + idx);
            return (
              <div
                key={idx}
                className="flex flex-col gap-2.5 rounded-lg border border-border-subtle bg-surface-sunken p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="accent">Variant {letter}</Badge>
                  <div className="flex items-center gap-1">
                    {variant.templateKey && (
                      <Link
                        href={`/studio/${variant.templateKey}`}
                        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-accent hover:bg-accent-soft"
                      >
                        Email studio
                        <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
                      </Link>
                    )}
                    {!readOnly && (step.variants?.length ?? 0) > 2 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        iconOnly
                        aria-label={`Remove variant ${letter}`}
                        onClick={() =>
                          updateVariants((step.variants ?? []).filter((_, i) => i !== idx))
                        }
                      >
                        <Trash2 className="size-3.5 shrink-0 text-danger" aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <Label htmlFor={`variant-${idx}-key`}>Template key</Label>
                  <Input
                    id={`variant-${idx}-key`}
                    disabled={readOnly}
                    className="font-mono"
                    value={variant.templateKey}
                    onChange={(e) =>
                      updateVariants(
                        (step.variants ?? []).map((v, i) =>
                          i === idx ? { ...v, templateKey: e.target.value } : v,
                        ),
                      )
                    }
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <Label htmlFor={`variant-${idx}-subject`}>Subject</Label>
                  <Input
                    id={`variant-${idx}-subject`}
                    disabled={readOnly}
                    value={variant.subject}
                    onChange={(e) =>
                      updateVariants(
                        (step.variants ?? []).map((v, i) =>
                          i === idx ? { ...v, subject: e.target.value } : v,
                        ),
                      )
                    }
                  />
                </div>
              </div>
            );
          })}

          {!readOnly && (
            <Button
              size="sm"
              variant="secondary"
              iconSide="left"
              onClick={() =>
                updateVariants([
                  ...(step.variants ?? []),
                  {
                    templateKey: `${sequenceId}/variant-${String.fromCharCode(
                      97 + (step.variants?.length ?? 0),
                    )}`,
                    subject: "Variant subject",
                  },
                ])
              }
            >
              <Plus className="size-3.5 shrink-0" aria-hidden="true" />
              Add variant
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="send-template-key" required>
              Template key
            </Label>
            <Input
              id="send-template-key"
              disabled={readOnly}
              className="font-mono"
              value={step.templateKey ?? ""}
              placeholder={`${sequenceId}/welcome`}
              onChange={(e) =>
                onUpdate({
                  type: "send",
                  templateKey: e.target.value,
                  subject: step.subject ?? "",
                })
              }
            />
            {step.templateKey && (
              <Link
                href={`/studio/${step.templateKey}`}
                className="inline-flex w-fit items-center gap-1 text-xs font-medium text-accent hover:underline"
              >
                Open in Email studio →
              </Link>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="send-subject" required>
              Subject
            </Label>
            <Input
              id="send-subject"
              disabled={readOnly}
              value={step.subject ?? ""}
              placeholder="Welcome to {{ companyName }}, {{ firstName }}"
              onChange={(e) =>
                onUpdate({
                  type: "send",
                  templateKey: step.templateKey ?? "",
                  subject: e.target.value,
                })
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}

function WaitStepInspector({
  step,
  readOnly,
  onUpdate,
}: {
  step: WaitStep;
  readOnly: boolean;
  onUpdate: (next: WaitStep) => void;
}) {
  const parseField = (raw: string): number | undefined => {
    if (raw.trim() === "") return undefined;
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) return undefined;
    return Math.floor(n);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-lg border border-border-subtle bg-surface-sunken px-3 py-2">
        <p className="text-[11px] font-medium text-content-tertiary">Total delay</p>
        <p className="text-sm font-semibold text-content-primary tabular-nums">
          {humanizeWait(step)}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="wait-days">Days</Label>
          <Input
            id="wait-days"
            type="number"
            min={0}
            disabled={readOnly}
            className="font-mono tabular-nums"
            value={step.days ?? ""}
            placeholder="0"
            onChange={(e) => onUpdate({ ...step, days: parseField(e.target.value) })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="wait-hours">Hours</Label>
          <Input
            id="wait-hours"
            type="number"
            min={0}
            disabled={readOnly}
            className="font-mono tabular-nums"
            value={step.hours ?? ""}
            placeholder="0"
            onChange={(e) => onUpdate({ ...step, hours: parseField(e.target.value) })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="wait-minutes">Minutes</Label>
          <Input
            id="wait-minutes"
            type="number"
            min={0}
            disabled={readOnly}
            className="font-mono tabular-nums"
            value={step.minutes ?? ""}
            placeholder="0"
            onChange={(e) => onUpdate({ ...step, minutes: parseField(e.target.value) })}
          />
        </div>
      </div>
    </div>
  );
}

function ConditionStepInspector({
  step,
  path,
  sequenceId,
  readOnly,
  onUpdate,
  onSelectPath,
  onAddChildStep,
}: {
  step: ConditionStep;
  path: string;
  sequenceId: string;
  readOnly: boolean;
  onUpdate: (next: ConditionStep) => void;
  onSelectPath: (path: string) => void;
  onAddChildStep: (containerPath: string, child: SequenceStep) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="condition-check">Check type</Label>
        <Select
          disabled={readOnly}
          value={step.check}
          onValueChange={(value) => {
            const check = value as ConditionStep["check"];
            onUpdate({
              ...step,
              check,
              field: check === "has_been_sent" ? undefined : (step.field ?? "plan"),
              value: check === "subscriber_field_equals" ? (step.value ?? "pro") : undefined,
              templateKey:
                check === "has_been_sent"
                  ? (step.templateKey ?? `${sequenceId}/welcome`)
                  : undefined,
            });
          }}
        >
          <SelectTrigger id="condition-check">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="subscriber_field_exists">Subscriber field exists</SelectItem>
            <SelectItem value="subscriber_field_equals">Subscriber field equals</SelectItem>
            <SelectItem value="has_been_sent">Template has been sent</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {step.check !== "has_been_sent" && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="condition-field" required>
            Subscriber field
          </Label>
          <Input
            id="condition-field"
            disabled={readOnly}
            className="font-mono"
            value={step.field ?? ""}
            placeholder="upgradedAt"
            onChange={(e) => onUpdate({ ...step, field: e.target.value })}
          />
        </div>
      )}

      {step.check === "subscriber_field_equals" && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="condition-value" required>
            Expected value
          </Label>
          <Input
            id="condition-value"
            disabled={readOnly}
            className="font-mono"
            value={step.value ?? ""}
            placeholder="pro"
            onChange={(e) => onUpdate({ ...step, value: e.target.value })}
          />
        </div>
      )}

      {step.check === "has_been_sent" && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="condition-template-key" required>
            Template key
          </Label>
          <Input
            id="condition-template-key"
            disabled={readOnly}
            className="font-mono"
            value={step.templateKey ?? ""}
            placeholder={`${sequenceId}/welcome`}
            onChange={(e) => onUpdate({ ...step, templateKey: e.target.value })}
          />
        </div>
      )}

      <BranchStepList
        title={`Yes branch (${step.then.length})`}
        steps={step.then}
        containerPath={`${path}.then`}
        sequenceId={sequenceId}
        readOnly={readOnly}
        onSelectPath={onSelectPath}
        onAddStep={onAddChildStep}
      />

      <BranchStepList
        title={`No branch (${step.else?.length ?? 0})`}
        steps={step.else ?? []}
        containerPath={`${path}.else`}
        sequenceId={sequenceId}
        readOnly={readOnly}
        onSelectPath={onSelectPath}
        onAddStep={onAddChildStep}
      />
    </div>
  );
}

function ChoiceStepInspector({
  step,
  path,
  sequenceId,
  readOnly,
  onUpdate,
  onSelectPath,
  onAddChildStep,
}: {
  step: ChoiceStep;
  path: string;
  sequenceId: string;
  readOnly: boolean;
  onUpdate: (next: ChoiceStep) => void;
  onSelectPath: (path: string) => void;
  onAddChildStep: (containerPath: string, child: SequenceStep) => void;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="choice-field" required hint="JSONPath">
          Choice field
        </Label>
        <Input
          id="choice-field"
          disabled={readOnly}
          className="font-mono"
          value={step.field}
          placeholder="$.subscriber.attributes.platform"
          onChange={(e) => onUpdate({ ...step, field: e.target.value })}
        />
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-wide text-content-tertiary uppercase">
            Branches ({step.branches.length})
          </span>
          {!readOnly && (
            <Button
              size="sm"
              variant="ghost"
              iconSide="left"
              onClick={() =>
                onUpdate({
                  ...step,
                  branches: [
                    ...step.branches,
                    { value: `option-${step.branches.length + 1}`, steps: [] },
                  ],
                })
              }
            >
              <Plus className="size-3.5 shrink-0" aria-hidden="true" />
              Add branch
            </Button>
          )}
        </div>

        {step.branches.map((branch, idx) => (
          <div key={idx} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <Input
                  disabled={readOnly}
                  className="font-mono"
                  value={branch.value}
                  placeholder="Match value"
                  aria-label={`Branch ${idx + 1} value`}
                  onChange={(e) =>
                    onUpdate({
                      ...step,
                      branches: step.branches.map((b, i) =>
                        i === idx ? { ...b, value: e.target.value } : b,
                      ),
                    })
                  }
                />
              </div>
              {!readOnly && step.branches.length > 1 && (
                <Button
                  size="sm"
                  variant="ghost"
                  iconOnly
                  aria-label={`Remove branch ${idx + 1}`}
                  onClick={() =>
                    onUpdate({
                      ...step,
                      branches: step.branches.filter((_, i) => i !== idx),
                    })
                  }
                >
                  <Trash2 className="size-3.5 shrink-0 text-danger" aria-hidden="true" />
                </Button>
              )}
            </div>
            <BranchStepList
              title={`Steps when == "${branch.value || "…"}" (${branch.steps.length})`}
              steps={branch.steps}
              containerPath={`${path}.branch.${idx}`}
              sequenceId={sequenceId}
              readOnly={readOnly}
              onSelectPath={onSelectPath}
              onAddStep={onAddChildStep}
            />
          </div>
        ))}

        <BranchStepList
          title={`Default fallback (${step.default?.length ?? 0})`}
          steps={step.default ?? []}
          containerPath={`${path}.default`}
          sequenceId={sequenceId}
          readOnly={readOnly}
          onSelectPath={onSelectPath}
          onAddStep={onAddChildStep}
        />
      </div>
    </div>
  );
}

export function StepInspector({
  definition,
  selection,
  readOnly,
  onChange,
  onSelect,
}: StepInspectorProps) {
  const handleAddChildStep = (containerPath: string, child: SequenceStep) => {
    const res = appendStepToContainer(definition, containerPath, child);
    onChange(res.definition);
    onSelect({ kind: "step", path: res.newPath });
  };

  if (selection.kind === "trigger") {
    return (
      <aside
        aria-label="Workflow inspector"
        className="flex flex-col gap-4 rounded-xl border border-border-subtle bg-surface-raised p-4 shadow-raised lg:max-h-[780px] lg:overflow-y-auto"
      >
        {readOnly && (
          <p className="rounded-lg bg-surface-sunken px-3 py-2 text-xs text-content-secondary ring-1 ring-inset ring-border-subtle">
            Read-only in cloud mode. Open a local Mailshot project to edit{" "}
            <code className="font-mono text-content-primary">sequence.config.ts</code>.
          </p>
        )}
        <TriggerSenderInspector definition={definition} readOnly={readOnly} onChange={onChange} />
      </aside>
    );
  }

  const resolved = getStepAtPath(definition, selection.path);

  if (!resolved) {
    return (
      <aside
        aria-label="Workflow inspector"
        className="flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface-raised p-4 shadow-raised"
      >
        <p className="text-sm font-medium text-content-primary">Step not found</p>
        <p className="text-xs text-content-secondary">
          Select a node on the canvas to inspect or edit its settings.
        </p>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => onSelect({ kind: "trigger", section: "trigger" })}
        >
          Inspect trigger & sender
        </Button>
      </aside>
    );
  }

  const { step, index, siblingCount } = resolved;

  const stepTitleMap: Record<SequenceStep["type"], string> = {
    send: "Send step",
    wait: "Wait step",
    condition: "Condition step",
    choice: "Choice step",
  };

  return (
    <aside
      aria-label="Step inspector"
      className="flex flex-col gap-4 rounded-xl border border-border-subtle bg-surface-raised p-4 shadow-raised lg:max-h-[780px] lg:overflow-y-auto"
    >
      {readOnly && (
        <p className="rounded-lg bg-surface-sunken px-3 py-2 text-xs text-content-secondary ring-1 ring-inset ring-border-subtle">
          Read-only in cloud mode. Open a local Mailshot project to edit steps.
        </p>
      )}

      <div className="flex items-start justify-between gap-2 pb-3 hairline-b">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-content-primary">{stepTitleMap[step.type]}</h2>
          <p className="mt-0.5 font-mono text-xs text-content-tertiary">{selection.path}</p>
        </div>

        {!readOnly && (
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              disabled={index === 0}
              aria-label="Move step up"
              onClick={() => {
                const res = moveStepAtPath(definition, selection.path, "up");
                onChange(res.definition);
                onSelect({ kind: "step", path: res.nextPath });
              }}
            >
              <ArrowUp className="size-3.5 shrink-0" aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              disabled={index >= siblingCount - 1}
              aria-label="Move step down"
              onClick={() => {
                const res = moveStepAtPath(definition, selection.path, "down");
                onChange(res.definition);
                onSelect({ kind: "step", path: res.nextPath });
              }}
            >
              <ArrowDown className="size-3.5 shrink-0" aria-hidden="true" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              iconOnly
              aria-label="Delete step"
              onClick={() => {
                onChange(deleteStepAtPath(definition, selection.path));
                onSelect({ kind: "trigger", section: "trigger" });
              }}
            >
              <Trash2 className="size-3.5 shrink-0 text-danger" aria-hidden="true" />
            </Button>
          </div>
        )}
      </div>

      {step.type === "send" && (
        <SendStepInspector
          step={step}
          sequenceId={definition.id}
          readOnly={readOnly}
          onUpdate={(nextStep) =>
            onChange(updateStepAtPath(definition, selection.path, () => nextStep))
          }
        />
      )}

      {step.type === "wait" && (
        <WaitStepInspector
          step={step}
          readOnly={readOnly}
          onUpdate={(nextStep) =>
            onChange(updateStepAtPath(definition, selection.path, () => nextStep))
          }
        />
      )}

      {step.type === "condition" && (
        <ConditionStepInspector
          step={step}
          path={selection.path}
          sequenceId={definition.id}
          readOnly={readOnly}
          onUpdate={(nextStep) =>
            onChange(updateStepAtPath(definition, selection.path, () => nextStep))
          }
          onSelectPath={(path) => onSelect({ kind: "step", path })}
          onAddChildStep={handleAddChildStep}
        />
      )}

      {step.type === "choice" && (
        <ChoiceStepInspector
          step={step}
          path={selection.path}
          sequenceId={definition.id}
          readOnly={readOnly}
          onUpdate={(nextStep) =>
            onChange(updateStepAtPath(definition, selection.path, () => nextStep))
          }
          onSelectPath={(path) => onSelect({ kind: "step", path })}
          onAddChildStep={handleAddChildStep}
        />
      )}
    </aside>
  );
}
