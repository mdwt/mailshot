"use client";

import * as React from "react";
import {
  ChevronDown,
  FileCode2,
  FolderOpen,
  Palette,
  Send,
  SlidersHorizontal,
  UploadCloud,
} from "lucide-react";
import { getPresetDisplayName } from "./component-library";
import type { StudioPresetSummary, StudioTemplateSummary } from "./types";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  InfoTooltip,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Switch,
} from "@/components/ui";

export interface PublishTargets {
  s3: boolean;
  local: boolean;
}

export interface StudioToolbarProps {
  templateKey: string;
  onTemplateKeyChange: (next: string) => void;
  subject: string;
  onSubjectChange: (next: string) => void;
  templates: StudioTemplateSummary[];
  presets: StudioPresetSummary[];
  loadingTemplate: boolean;
  onSelectPreset: (presetId: string) => void;
  onSelectTemplate: (key: string) => void;
  onOpenBrandKit: () => void;
  onOpenTestSend: () => void;
  publishTargets: PublishTargets;
  onPublishTargetsChange: (next: PublishTargets) => void;
  awsConfigured: boolean;
  localAvailable: boolean;
  publishing: boolean;
  canPublish: boolean;
  onPublish: () => void;
}

export function StudioToolbar({
  templateKey,
  onTemplateKeyChange,
  subject,
  onSubjectChange,
  templates,
  presets,
  loadingTemplate,
  onSelectPreset,
  onSelectTemplate,
  onOpenBrandKit,
  onOpenTestSend,
  publishTargets,
  onPublishTargetsChange,
  awsConfigured,
  localAvailable,
  publishing,
  canPublish,
  onPublish,
}: StudioToolbarProps) {
  const targetLabel = React.useMemo(() => {
    const active: string[] = [];
    if (publishTargets.s3 && awsConfigured) active.push("S3");
    if (publishTargets.local && localAvailable) active.push("local");
    if (active.length === 0) return "Publish";
    if (active.length === 2) return "Publish";
    return active[0] === "S3" ? "Publish to S3" : "Save local";
  }, [publishTargets, awsConfigured, localAvailable]);

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 bg-surface-page px-3 py-2 hairline-b">
      {/* Left: Template Picker + Editable templateKey & subject */}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="secondary"
              size="sm"
              iconSide="left"
              loading={loadingTemplate}
              aria-label="Choose template or starter preset"
            >
              <FolderOpen className="size-3.5 shrink-0" aria-hidden="true" />
              <span>Templates</span>
              <ChevronDown className="size-3.5 shrink-0 text-content-tertiary" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="max-h-[420px] w-80 overflow-y-auto">
            <DropdownMenuLabel className="flex items-center justify-between">
              <span>Starter presets</span>
              <span className="font-normal text-content-tertiary tabular-nums">
                {presets.length}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuGroup>
              {presets.map((preset) => (
                <DropdownMenuItem
                  key={preset.id}
                  onSelect={() => onSelectPreset(preset.id)}
                  className="flex flex-col items-start gap-0.5 py-2"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-medium text-content-primary">
                      {getPresetDisplayName(preset)}
                    </span>
                    <Badge tone="neutral" className="capitalize">
                      {preset.category}
                    </Badge>
                  </div>
                  <span className="line-clamp-1 text-xs text-content-tertiary">
                    {preset.previewText}
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>

            <DropdownMenuSeparator />
            <DropdownMenuLabel className="flex items-center justify-between">
              <span>Saved templates</span>
              <span className="font-normal text-content-tertiary tabular-nums">
                {templates.length}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuGroup>
              {templates.length === 0 ? (
                <div className="px-2 py-2.5 text-xs text-content-tertiary">
                  No saved templates yet. Publish a design to save it to S3 or your local project.
                </div>
              ) : (
                templates.map((item) => (
                  <DropdownMenuItem
                    key={item.templateKey}
                    onSelect={() => onSelectTemplate(item.templateKey)}
                    className="flex items-center justify-between gap-2 py-1.5"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <FileCode2
                        className="size-3.5 shrink-0 text-content-tertiary"
                        aria-hidden="true"
                      />
                      <span className="truncate text-xs text-content-primary">
                        {item.templateKey}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      {item.inS3 && <Badge tone="accent">S3</Badge>}
                      {item.inLocal && <Badge tone="neutral">Local</Badge>}
                    </span>
                  </DropdownMenuItem>
                ))
              )}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Editable templateKey — calm recessed well */}
        <label className="flex h-7 min-w-[160px] flex-1 items-center gap-1.5 rounded-lg bg-surface-sunken/70 px-2.5 transition-colors hover:bg-surface-hover/70 focus-within:bg-surface-raised focus-within:ring-1 focus-within:ring-accent sm:max-w-[230px]">
          <span className="shrink-0 text-xs font-medium text-content-tertiary select-none">
            Key
          </span>
          <input
            type="text"
            aria-label="Template key"
            value={templateKey}
            onChange={(e) => onTemplateKeyChange(e.target.value)}
            placeholder="broadcasts/april-update"
            className="w-full min-w-0 bg-transparent text-base text-content-primary placeholder:text-content-tertiary focus:outline-none pointer-fine:text-xs"
          />
        </label>

        {/* Editable subject — calm recessed well */}
        <label className="flex h-7 min-w-[200px] flex-[1.6] items-center gap-1.5 rounded-lg bg-surface-sunken/70 px-2.5 transition-colors hover:bg-surface-hover/70 focus-within:bg-surface-raised focus-within:ring-1 focus-within:ring-accent">
          <span className="shrink-0 text-xs font-medium text-content-tertiary select-none">
            Subject
          </span>
          <input
            type="text"
            aria-label="Email subject line"
            value={subject}
            onChange={(e) => onSubjectChange(e.target.value)}
            placeholder="Welcome to Mailshot, {{ firstName }}"
            className="w-full min-w-0 bg-transparent text-base text-content-primary placeholder:text-content-tertiary focus:outline-none pointer-fine:text-xs"
          />
        </label>
      </div>

      {/* Right: Brand kit, Test send, Publish target options, single Primary CTA */}
      <div className="flex shrink-0 items-center gap-1.5">
        <Button variant="ghost" size="sm" iconSide="left" onClick={onOpenBrandKit}>
          <Palette className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Brand kit</span>
        </Button>

        <Button variant="secondary" size="sm" iconSide="left" onClick={onOpenTestSend}>
          <Send className="size-3.5 shrink-0" aria-hidden="true" />
          <span>Test send</span>
        </Button>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm" iconOnly aria-label="Publish destinations">
              <SlidersHorizontal className="size-3.5 shrink-0" aria-hidden="true" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-64 p-3.5">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-medium text-content-primary">Publish destinations</p>
                <InfoTooltip
                  content="Writes compiled HTML, plain text, and JSON spec artifacts to each enabled target."
                  label="About publish destinations"
                  side="left"
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-sunken/70 px-2.5 py-2">
                <div className="flex flex-col">
                  <span className="text-xs font-medium text-content-primary">AWS S3</span>
                  <span className="text-[0.6875rem] text-content-tertiary">
                    {awsConfigured ? "Template bucket ready" : "Not configured"}
                  </span>
                </div>
                <Switch
                  aria-label="Publish to AWS S3"
                  checked={publishTargets.s3 && awsConfigured}
                  disabled={!awsConfigured}
                  onCheckedChange={(checked) =>
                    onPublishTargetsChange({ ...publishTargets, s3: checked })
                  }
                />
              </div>

              <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-sunken/70 px-2.5 py-2">
                <div className="flex flex-col">
                  <span className="text-xs font-medium text-content-primary">Local project</span>
                  <span className="text-[0.6875rem] text-content-tertiary">
                    {localAvailable ? "build/ & sequences/specs/" : "Cloud mode active"}
                  </span>
                </div>
                <Switch
                  aria-label="Save to local project"
                  checked={publishTargets.local && localAvailable}
                  disabled={!localAvailable}
                  onCheckedChange={(checked) =>
                    onPublishTargetsChange({
                      ...publishTargets,
                      local: checked,
                    })
                  }
                />
              </div>
            </div>
          </PopoverContent>
        </Popover>

        <Button
          variant="primary"
          size="sm"
          iconSide="left"
          loading={publishing}
          disabled={!canPublish}
          onClick={onPublish}
        >
          <UploadCloud className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{targetLabel}</span>
        </Button>
      </div>
    </header>
  );
}
