"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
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

export interface BrandThemeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  theme: EmailBrandTheme;
  awsConfigured: boolean;
  onPreviewChange: (next: EmailBrandTheme) => void;
  onSaved: (saved: EmailBrandTheme) => void;
}

export function BrandThemeDialog({
  open,
  onOpenChange,
  theme,
  awsConfigured,
  onPreviewChange,
  onSaved,
}: BrandThemeDialogProps) {
  const [draft, setDraft] = React.useState<EmailBrandTheme>(theme);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const baselineRef = React.useRef<EmailBrandTheme>(theme);

  React.useEffect(() => {
    if (open) {
      baselineRef.current = theme;
      setDraft(theme);
      setError(null);
    }
  }, [open, theme]);

  const updateField = <K extends keyof EmailBrandTheme>(key: K, value: EmailBrandTheme[K]) => {
    setDraft((prev) => {
      const next = { ...prev, [key]: value };
      onPreviewChange(next);
      return next;
    });
  };

  const footerLinks = draft.footerLinks ?? [];

  const updateFooterLink = (index: number, field: "label" | "href", value: string) => {
    const nextLinks = footerLinks.map((item, idx) =>
      idx === index ? { ...item, [field]: value } : item,
    );
    updateField("footerLinks", nextLinks);
  };

  const addFooterLink = () => {
    updateField("footerLinks", [...footerLinks, { label: "Website", href: "https://" }]);
  };

  const removeFooterLink = (index: number) => {
    updateField(
      "footerLinks",
      footerLinks.filter((_, idx) => idx !== index),
    );
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && !saving) {
      onPreviewChange(baselineRef.current);
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSaving(true);

    const toastId = toast.loading("Saving brand kit…");

    const cleanedLinks = (draft.footerLinks ?? [])
      .map((l) => ({ label: l.label.trim(), href: l.href.trim() }))
      .filter((l) => l.label.length > 0 && l.href.length > 0);

    try {
      const data = await studioFetch<{
        theme?: EmailBrandTheme;
        persisted?: boolean;
        message?: string;
      }>(
        "/api/studio/brand",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...draft,
            footerLinks: cleanedLinks,
          }),
        },
        "save your brand kit",
      );

      if (!data.theme) {
        const msg = "We couldn't save your brand kit. Please try again.";
        setError(msg);
        toast.error(msg, { id: toastId });
        setSaving(false);
        return;
      }

      baselineRef.current = data.theme;
      onSaved(data.theme);
      toast.success(
        data.persisted
          ? "Brand kit saved."
          : (data.message ?? "Brand kit applied to your preview."),
        { id: toastId },
      );
      setSaving(false);
      onOpenChange(false);
    } catch (err) {
      const msg = formatFriendlyError(err, "save your brand kit");
      setError(msg);
      toast.error(msg, { id: toastId });
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-1.5">
            <DialogTitle>Brand kit</DialogTitle>
            <InfoTooltip
              content="Default logo, accent color, corner radius, and compliance footer applied across rendered emails. Changes preview live."
              label="About brand kit"
              side="right"
            />
          </div>
          <DialogDescription className="sr-only">
            Configure brand colors, logo, and compliance footer settings for rendered emails.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="brand-company" required>
                Company name
              </Label>
              <Input
                id="brand-company"
                value={draft.companyName}
                onChange={(e) => updateField("companyName", e.target.value)}
                placeholder="Acme Inc."
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="brand-accent" required>
                Accent color
              </Label>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="brand-accent-picker"
                  className="relative inline-flex size-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-lg ring-1 ring-inset ring-border-strong"
                  style={{ backgroundColor: draft.accentColor }}
                  title="Pick accent color"
                >
                  <input
                    id="brand-accent-picker"
                    type="color"
                    aria-label="Pick accent color"
                    value={
                      /^#[0-9a-fA-F]{6}$/.test(draft.accentColor) ? draft.accentColor : "#18181b"
                    }
                    onChange={(e) => updateField("accentColor", e.target.value)}
                    className="absolute inset-0 cursor-pointer opacity-0"
                  />
                </label>
                <div className="flex-1">
                  <Input
                    id="brand-accent"
                    value={draft.accentColor}
                    onChange={(e) => updateField("accentColor", e.target.value)}
                    placeholder="#18181b"
                    className="tabular-nums"
                    required
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="brand-logo" hint="Optional HTTPS image">
                Logo URL
              </Label>
              <Input
                id="brand-logo"
                type="url"
                value={draft.logoUrl ?? ""}
                onChange={(e) => updateField("logoUrl", e.target.value || undefined)}
                placeholder="https://example.com/logo.png"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="brand-radius" hint="0–24 px">
                Border radius
              </Label>
              <Input
                id="brand-radius"
                type="number"
                min={0}
                max={24}
                value={draft.borderRadius}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  updateField(
                    "borderRadius",
                    Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(24, parsed)),
                  );
                }}
                className="tabular-nums"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="brand-address" hint="CAN-SPAM / GDPR footer">
              Physical address
            </Label>
            <Input
              id="brand-address"
              value={draft.physicalAddress ?? ""}
              onChange={(e) => updateField("physicalAddress", e.target.value)}
              placeholder="123 Market St, San Francisco, CA 94105"
            />
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <Label>Footer links</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                iconSide="left"
                onClick={addFooterLink}
              >
                <Plus className="size-3.5 shrink-0" aria-hidden="true" />
                Add link
              </Button>
            </div>

            {footerLinks.length === 0 ? (
              <p className="rounded-xl bg-surface-sunken/70 px-3.5 py-2.5 text-xs text-content-tertiary">
                No footer links configured. Add links for your website, docs, or privacy policy.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {footerLinks.map((link, index) => (
                  <div key={index} className="grid grid-cols-[1fr_1.4fr_auto] items-center gap-2">
                    <Input
                      aria-label={`Footer link ${index + 1} label`}
                      value={link.label}
                      onChange={(e) => updateFooterLink(index, "label", e.target.value)}
                      placeholder="Label"
                    />
                    <Input
                      aria-label={`Footer link ${index + 1} URL`}
                      value={link.href}
                      onChange={(e) => updateFooterLink(index, "href", e.target.value)}
                      placeholder="https://example.com"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="md"
                      iconOnly
                      aria-label={`Remove footer link ${index + 1}`}
                      onClick={() => removeFooterLink(index)}
                    >
                      <Trash2
                        className="size-4 shrink-0 text-content-tertiary"
                        aria-hidden="true"
                      />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {!awsConfigured && (
            <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
              AWS isn&apos;t connected yet. Saving applies this brand kit to your preview session;
              connect AWS in Settings to persist across sessions.
            </p>
          )}

          {error && (
            <p role="alert" className="rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => handleOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Save brand kit
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
