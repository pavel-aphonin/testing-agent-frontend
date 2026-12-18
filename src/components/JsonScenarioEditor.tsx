import Editor, { type OnMount } from "@monaco-editor/react";
import { Alert } from "antd";
import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";

import { useResolvedTheme } from "@/hooks/useResolvedTheme";

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** Test data variables suggested after `{{`. Same shape as VarAutocompleteInput. */
  variables: { key: string; value?: string }[];
  height?: number | string;
  /** Optional syntax/schema error message shown above the editor. */
  parseError?: string | null;
}

/**
 * PER-74: JSON editor (Monaco) for the Scenarios page.
 */
export function JsonScenarioEditor({
  value,
  onChange,
  variables,
  height = 580,
  parseError,
}: Props) {
  const { t } = useTranslation();
  const resolvedTheme = useResolvedTheme();
  const variablesRef = useRef(variables);
  useEffect(() => {
    variablesRef.current = variables;
  }, [variables]);

  const handleMount: OnMount = (editor, monaco) => {
    const provider = monaco.languages.registerCompletionItemProvider("json", {
      triggerCharacters: ["{", ".", "-"],
      provideCompletionItems(
        model: {
          getValueInRange: (r: {
            startLineNumber: number;
            startColumn: number;
            endLineNumber: number;
            endColumn: number;
          }) => string;
          getLineMaxColumn: (lineNumber: number) => number;
        },
        position: { lineNumber: number; column: number },
      ) {
        const lineText = model.getValueInRange({
          startLineNumber: position.lineNumber,
          startColumn: 1,
          endLineNumber: position.lineNumber,
          endColumn: position.column,
        });
        const m = lineText.match(/\{\{\s*([\w.-]*)$/);
        if (!m) return { suggestions: [] };

        const afterText = model.getValueInRange({
          startLineNumber: position.lineNumber,
          startColumn: position.column,
          endLineNumber: position.lineNumber,
          endColumn: model.getLineMaxColumn(position.lineNumber),
        });
        const closingMatch = afterText.match(/^\s*\}{1,2}/);

        const queryStart = position.column - m[1].length;
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: queryStart,
          endColumn: position.column + (closingMatch ? closingMatch[0].length : 0),
        };

        return {
          suggestions: variablesRef.current.map((v) => ({
            label: v.key,
            kind: monaco.languages.CompletionItemKind.Variable,
            insertText: `${v.key}}}`,
            detail: v.value
              ? v.value.length > 60
                ? v.value.slice(0, 60) + "…"
                : v.value
              : undefined,
            range,
          })),
        };
      },
    });

    editor.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Alt | monaco.KeyCode.KeyF,
      () => {
        editor.getAction("editor.action.formatDocument")?.run();
      },
    );

    editor.onDidDispose(() => provider.dispose());
  };

  return (
    <div>
      {parseError && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 10 }}
          title={t("scenarios.jsonSyntaxErrorTitle")}
          description={t("scenarios.jsonSyntaxErrorDesc", { error: parseError })}
        />
      )}
      <Editor
        height={height}
        language="json"
        loading={t("scenarios.editorLoading")}
        theme={resolvedTheme === "dark" ? "vs-dark" : "light"}
        value={value}
        onChange={(v) => onChange(v ?? "")}
        onMount={handleMount}
        options={{
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          fontSize: 13,
          tabSize: 2,
          formatOnPaste: true,
          formatOnType: false,
          wordWrap: "on",
          automaticLayout: true,
        }}
      />
    </div>
  );
}
