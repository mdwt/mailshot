"use client";

import * as React from "react";
import CodeMirror from "@uiw/react-codemirror";
import { javascript } from "@codemirror/lang-javascript";
import { useTheme } from "next-themes";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button } from "@/components/ui";

export interface ConfigViewerProps {
  source: string;
  filePath: string;
  isDirty: boolean;
  wasNonCanonical: boolean;
}

export function ConfigViewer({ source, filePath, isDirty, wasNonCanonical }: ConfigViewerProps) {
  const { resolvedTheme } = useTheme();
  const [copied, setCopied] = React.useState(false);

  const extensions = React.useMemo(() => [javascript({ typescript: true })], []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(source);
      setCopied(true);
      toast.success("Copied sequence.config.ts to clipboard");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-sunken px-3.5 py-2.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <code className="truncate font-mono text-xs text-content-primary">{filePath}</code>
          {isDirty ? (
            <Badge tone="accent">Unsaved preview</Badge>
          ) : (
            <Badge tone="neutral">Canonical preview</Badge>
          )}
          {wasNonCanonical && (
            <Badge tone="warning">Custom file on disk — saving normalizes format</Badge>
          )}
        </div>

        <Button size="sm" variant="secondary" iconSide="left" onClick={() => void handleCopy()}>
          {copied ? (
            <Check className="size-3.5 shrink-0 text-success" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5 shrink-0" aria-hidden="true" />
          )}
          {copied ? "Copied" : "Copy config"}
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface-page text-sm">
        <CodeMirror
          value={source}
          extensions={extensions}
          theme={resolvedTheme === "dark" ? "dark" : "light"}
          editable={false}
          readOnly
          basicSetup={{
            lineNumbers: true,
            foldGutter: true,
            highlightActiveLine: false,
            highlightActiveLineGutter: false,
          }}
          minHeight="420px"
          maxHeight="680px"
        />
      </div>
    </div>
  );
}
