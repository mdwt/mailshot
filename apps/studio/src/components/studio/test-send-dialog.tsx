"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import type { Spec } from "@json-render/core";
import type { EmailBrandTheme } from "@mailshot/shared";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  InfoTooltip,
  Input,
  Label,
} from "@/components/ui";
import { formatFriendlyError, studioFetch } from "@/lib/errors";

export interface TestSendDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  subject: string;
  spec: Spec | null;
  theme: EmailBrandTheme;
  sampleData: Record<string, unknown>;
  awsConfigured: boolean;
}

export function TestSendDialog({
  open,
  onOpenChange,
  subject,
  spec,
  theme,
  sampleData,
  awsConfigured,
}: TestSendDialogProps) {
  const [to, setTo] = React.useState("");
  const [fromEmail, setFromEmail] = React.useState("");
  const [fromName, setFromName] = React.useState(theme.companyName);
  const [replyToEmail, setReplyToEmail] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (open) {
      setError(null);
      if (!fromName) {
        setFromName(theme.companyName);
      }
    }
  }, [open, theme.companyName, fromName]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!spec) {
      setError("Create or load an email spec before sending a test.");
      return;
    }

    const recipient = to.trim();
    setError(null);
    setSending(true);
    const toastId = toast.loading(`Sending test email to ${recipient}…`);

    try {
      const data = await studioFetch<{
        ok?: boolean;
        messageId?: string;
      }>(
        "/api/studio/test-send",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            to: recipient,
            subject: subject.trim() || "Test email",
            spec,
            theme,
            sender: {
              fromEmail: fromEmail.trim(),
              fromName: fromName.trim(),
              replyToEmail: replyToEmail.trim() || undefined,
            },
            sampleData,
          }),
        },
        "send the test email",
      );

      if (!data.ok) {
        const msg =
          "Couldn't send the test email. Please check your sender settings and try again.";
        setError(msg);
        toast.error(msg, { id: toastId });
        setSending(false);
        return;
      }

      toast.success(`Test email sent to ${recipient}.`, {
        id: toastId,
        description: data.messageId ? `Message ID: ${data.messageId}` : undefined,
      });
      setSending(false);
      onOpenChange(false);
    } catch (err) {
      const msg = formatFriendlyError(err, "send the test email");
      setError(msg);
      toast.error(msg, { id: toastId });
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-1.5">
            <DialogTitle>Test send</DialogTitle>
            <InfoTooltip
              content="Renders the current email with your active Liquid variables and sends a copy via Amazon SES with a [Test] subject prefix."
              label="About test send"
              side="right"
            />
          </div>
          <DialogDescription className="sr-only">
            Send a rendered test copy of the active email via Amazon SES.
          </DialogDescription>
        </DialogHeader>

        {!awsConfigured && (
          <div className="rounded-lg bg-warning-soft px-3 py-2.5 text-xs text-warning">
            Amazon SES isn&apos;t connected yet. Add your stack details and credentials in{" "}
            <Link href="/settings" className="font-medium underline underline-offset-2">
              Settings
            </Link>{" "}
            to send test emails.
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="test-to" required>
              Recipient email
            </Label>
            <Input
              id="test-to"
              type="email"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="you@company.com"
              required
              autoFocus
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="test-from-email" required>
                From email
              </Label>
              <Input
                id="test-from-email"
                type="email"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                placeholder="hello@yourdomain.com"
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="test-from-name" required>
                From name
              </Label>
              <Input
                id="test-from-name"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="Mailshot"
                required
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="test-reply-to" hint="Optional">
              Reply-to email
            </Label>
            <Input
              id="test-reply-to"
              type="email"
              value={replyToEmail}
              onChange={(e) => setReplyToEmail(e.target.value)}
              placeholder="support@yourdomain.com"
            />
          </div>

          {error && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => onOpenChange(false)}
              disabled={sending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={sending}
              disabled={!awsConfigured || !spec}
            >
              Test send
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
