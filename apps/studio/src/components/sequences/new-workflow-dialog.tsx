"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { SequenceDefinition, SequenceStep } from "@mailshot/shared";
import { isValidSequenceId } from "./sequence-helpers";
import { formatFriendlyError, studioFetch } from "@/lib/errors";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "@/components/ui";

type StarterPreset = "welcome-followup" | "single-email" | "empty";

export interface NewWorkflowDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existingIds: string[];
}

function buildStarterSteps(id: string, preset: StarterPreset): SequenceStep[] {
  if (preset === "empty") return [];
  if (preset === "single-email") {
    return [
      {
        type: "send",
        templateKey: `${id}/welcome`,
        subject: "Welcome aboard, {{ firstName }}",
      },
    ];
  }
  return [
    {
      type: "send",
      templateKey: `${id}/welcome`,
      subject: "Welcome aboard, {{ firstName }}",
    },
    {
      type: "wait",
      days: 2,
    },
    {
      type: "send",
      templateKey: `${id}/getting-started`,
      subject: "Quick tips to get started",
    },
  ];
}

export function NewWorkflowDialog({ open, onOpenChange, existingIds }: NewWorkflowDialogProps) {
  const router = useRouter();
  const [id, setId] = React.useState("");
  const [detailType, setDetailType] = React.useState("user.signed_up");
  const [fromName, setFromName] = React.useState("");
  const [fromEmail, setFromEmail] = React.useState("");
  const [transactional, setTransactional] = React.useState(false);
  const [preset, setPreset] = React.useState<StarterPreset>("welcome-followup");
  const [submitting, setSubmitting] = React.useState(false);
  const [idError, setIdError] = React.useState<string | undefined>();
  const [formError, setFormError] = React.useState<string | undefined>();

  const reset = () => {
    setId("");
    setDetailType("user.signed_up");
    setFromName("");
    setFromEmail("");
    setTransactional(false);
    setPreset("welcome-followup");
    setIdError(undefined);
    setFormError(undefined);
  };

  const validateId = (raw: string): string | undefined => {
    const trimmed = raw.trim();
    if (!trimmed) return "Workflow ID is required.";
    if (!isValidSequenceId(trimmed)) {
      return "Use lowercase kebab-case (e.g. trial-onboarding).";
    }
    if (existingIds.includes(trimmed)) {
      return `Workflow "${trimmed}" already exists.`;
    }
    return undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(undefined);

    const trimmedId = id.trim();
    const idErr = validateId(trimmedId);
    setIdError(idErr);
    if (idErr) return;

    if (!detailType.trim() || !fromName.trim() || !fromEmail.trim()) {
      setFormError("Trigger event, sender name, and sender email are required.");
      return;
    }

    const definition: SequenceDefinition = {
      id: trimmedId,
      sender: {
        fromName: fromName.trim(),
        fromEmail: fromEmail.trim(),
      },
      ...(transactional ? { transactional: true } : {}),
      trigger: {
        detailType: detailType.trim(),
        subscriberMapping: {
          email: "$.detail.email",
          firstName: "$.detail.firstName",
          attributes: "$.detail",
        },
      },
      timeoutMinutes: 43200,
      steps: buildStarterSteps(trimmedId, preset),
    };

    setSubmitting(true);
    const toastId = toast.loading("Creating workflow…");
    try {
      await studioFetch<{ id?: string }>(
        "/api/sequences",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: trimmedId, definition }),
        },
        "create the workflow",
      );
      toast.success(`Created workflow ${trimmedId}`, { id: toastId });
      onOpenChange(false);
      reset();
      router.push(`/sequences/${encodeURIComponent(trimmedId)}`);
      router.refresh();
    } catch (err) {
      const msg = formatFriendlyError(err, "create the workflow");
      setFormError(msg);
      toast.error(msg, { id: toastId });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!submitting) {
          onOpenChange(nextOpen);
          if (!nextOpen) reset();
        }
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>New workflow</DialogTitle>
          <DialogDescription>
            Creates sequences/{id.trim() || "workflow-id"}/sequence.config.ts in your project.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-seq-id" required hint="Kebab-case">
              Workflow ID
            </Label>
            <Input
              id="new-seq-id"
              placeholder="onboarding"
              value={id}
              error={idError}
              onChange={(e) => {
                const value = e.target.value.toLowerCase();
                setId(value);
                if (idError) setIdError(validateId(value));
              }}
              autoFocus
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-seq-trigger" required hint="EventBridge detail-type">
              Trigger event
            </Label>
            <Input
              id="new-seq-trigger"
              placeholder="user.signed_up"
              value={detailType}
              onChange={(e) => setDetailType(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-seq-from-name" required>
                From name
              </Label>
              <Input
                id="new-seq-from-name"
                placeholder="Acme Team"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-seq-from-email" required>
                From email
              </Label>
              <Input
                id="new-seq-from-email"
                type="email"
                placeholder="hello@example.com"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="new-seq-starter">Starter steps</Label>
            <Select value={preset} onValueChange={(value) => setPreset(value as StarterPreset)}>
              <SelectTrigger id="new-seq-starter">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="welcome-followup">
                  Welcome email → Wait 2 days → Follow-up (3 steps)
                </SelectItem>
                <SelectItem value="single-email">Single welcome email (1 step)</SelectItem>
                <SelectItem value="empty">Empty sequence (0 steps)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-xl bg-surface-sunken/70 px-3.5 py-2.5">
            <div>
              <Label htmlFor="new-seq-transactional">Transactional workflow</Label>
              <p className="text-xs text-content-tertiary">
                Bypasses marketing unsubscribes and omits List-Unsubscribe headers.
              </p>
            </div>
            <Switch
              id="new-seq-transactional"
              checked={transactional}
              onCheckedChange={setTransactional}
            />
          </div>

          {formError && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {formError}
            </p>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary" disabled={submitting}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="primary" loading={submitting}>
              Create workflow
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
