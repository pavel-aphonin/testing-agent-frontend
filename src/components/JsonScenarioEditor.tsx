import Editor, { type OnMount } from "@monaco-editor/react";
import { InfoCircleOutlined } from "@ant-design/icons";
import { Alert, Input } from "antd";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";



interface Props {
  readOnly?: boolean;
  value: string;
  onChange: (value: string) => void;
  /** Test data variables suggested after `{{`. Same shape as VarAutocompleteInput. */
  variables: { key: string; value?: string }[];
  height?: number | string;
  /** Optional syntax/schema error message shown below the editable source. */
  parseError?: string | null;
  errorLine?: number;
}

/**
 * PER-74: JSON editor (Monaco) for the Scenarios page.
 */
export function JsonScenarioEditor({
  readOnly = false,
  value,
  onChange,
  variables,
  height = 580,
  parseError,
  errorLine,
}: Props) {
  const { t } = useTranslation();

  const sourceHeight = !parseError ? height : typeof height === "number"
    ? Math.max(160, Math.round(height * 0.625))
    : `max(160px, calc(${height} - 96px))`;
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const [plain, setPlain] = useState(false);
  const gutterRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (ready || plain) return;
    const timer = window.setTimeout(() => setPlain(true), 4000);
    return () => window.clearTimeout(timer);
  }, [ready, plain]);
  const variablesRef = useRef(variables);
  useEffect(() => {
    variablesRef.current = variables;
  }, [variables]);

  useEffect(() => {
    const editor = editorRef.current;
    if (!ready || !editor || !errorLine) return;
    const decoration = editor.createDecorationsCollection([{
      range: { startLineNumber: errorLine, endLineNumber: errorLine,
        startColumn: 1, endColumn: editor.getModel()?.getLineMaxColumn(errorLine) ?? 1 },
      options: { inlineClassName: "mk-json-error-text" },
    }]);
    return () => decoration.clear();
  }, [ready, errorLine, value]);

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    setReady(true);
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
    <div className="mk-code-panel" style={{ minHeight: height }}>
      {plain ? (
        <div className="mk-plain-editor" style={{ height: sourceHeight }}>
          <div aria-hidden="true" className="mk-json-gutter" ref={gutterRef}>
            {value.split("\n").map((_, i) => (
              <div key={i} className={i + 1 === errorLine ? "mk-json-error-line" : ""}>{i + 1}</div>
            ))}
          </div>
          <Input.TextArea aria-label="JSON" className="mk-json-source" dir="ltr"
            spellCheck={false} value={value} readOnly={readOnly} disabled={false} wrap="off"
            onScroll={e => {
              if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
            }}
            onChange={e => onChange(e.target.value)} />
        </div>
      ) : <Editor
        height={sourceHeight}
        language="json"
        loading={t("scenarios.editorLoading")}
        theme="markov-json"
        beforeMount={(monaco) => {
          monaco.editor.defineTheme("markov-json", {
            base: "vs-dark",
            inherit: true,
            colors: {
              "editor.background": "#151826",
              "editor.foreground": "#c3e3ff",
              "editorLineNumber.foreground": "#959db4",
            },
            rules: ["string", "string.key.json", "string.value.json", "delimiter"].map(
              token => ({ token, foreground: "c3e3ff" }),
            ),
          });
        }}
        value={value}
        onChange={(v) => onChange(v ?? "")}
        onMount={handleMount}
        options={{
          readOnly,
          padding: { top: 26, bottom: 24 },
          renderLineHighlight: "none",
          lineNumbersMinChars: 4,
          lineDecorationsWidth: 33,
          guides: { indentation: false },
          bracketPairColorization: { enabled: false },
          minimap: { enabled: false },
          scrollBeyondLastLine: false,
          fontSize: 17,
          lineHeight: 35,
          fontWeight: "500",
          tabSize: 2,
          // Preserve line numbers from the source until explicitly formatted.
          formatOnPaste: false,
          stickyScroll: { enabled: false },
          formatOnType: false,
          wordWrap: "on",
          automaticLayout: true,
        }}
      />}
      {parseError && (
        <Alert
          type="error"
          showIcon
          icon={<InfoCircleOutlined />}
          role="alert"
          title={parseError}
        />
      )}
    </div>
  );
}
