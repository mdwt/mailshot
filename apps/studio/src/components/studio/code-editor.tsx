"use client";

import * as React from "react";
import { html } from "@codemirror/lang-html";
import { json } from "@codemirror/lang-json";
import CodeMirror from "@uiw/react-codemirror";
import { useTheme } from "next-themes";

export interface StudioCodeEditorProps {
  value: string;
  language: "json" | "html";
  readOnly?: boolean;
  onChange?: (value: string) => void;
  height?: string;
}

export function StudioCodeEditor({
  value,
  language,
  readOnly = false,
  onChange,
  height = "100%",
}: StudioCodeEditorProps) {
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const extensions = React.useMemo(() => [language === "json" ? json() : html()], [language]);

  const editorTheme = mounted && resolvedTheme === "dark" ? "dark" : "light";

  return (
    <CodeMirror
      value={value}
      height={height}
      theme={editorTheme}
      extensions={extensions}
      editable={!readOnly}
      readOnly={readOnly}
      onChange={onChange}
      basicSetup={{
        lineNumbers: true,
        highlightActiveLineGutter: !readOnly,
        highlightActiveLine: !readOnly,
        foldGutter: true,
        bracketMatching: true,
        autocompletion: !readOnly,
      }}
      className="h-full overflow-hidden text-xs [&_.cm-editor]:h-full [&_.cm-editor]:bg-surface-page [&_.cm-gutters]:border-border-subtle [&_.cm-gutters]:bg-surface-sunken [&_.cm-scroller]:font-mono"
    />
  );
}
