import { AutoComplete, Input, Typography, type InputRef } from "antd";
import { useMemo, useRef, useState } from "react";

interface Props {
  value?: string;
  onChange?: (v: string) => void;
  /** Test data variables available for substitution. */
  variables: { key: string; value?: string }[];
  placeholder?: string;
  size?: "small" | "middle" | "large";
}

/**
 * Text input that suggests test_data keys after typing `{` or `${`.
 *
 * Patterns supported (insertion):
 *   - `{name}`        → bare brace style (matches what scenarios used so far)
 *   - `${name}`       → dollar-brace style (alternative)
 *
 * Detection: the cursor must be on a token starting with `{` or `${`
 * with no closing `}` yet. We re-scan the substring up to the cursor
 * on every keystroke.
 */
export function VarAutocompleteInput({
  value = "",
  onChange,
  variables,
  placeholder,
  size,
}: Props) {
  const [innerValue, setInnerValue] = useState(value);
  const [cursorPos, setCursorPos] = useState<number | null>(null);
  const inputRef = useRef<InputRef>(null);

  const text = onChange ? value : innerValue;
  const setText = onChange ?? setInnerValue;

  const syncCursor = () => {
    const el = inputRef.current?.input;
    if (el && typeof el.selectionStart === "number") {
      setCursorPos(el.selectionStart);
    }
  };

  // Detect `{{query` or single `{query` (plus optional legacy `$` prefix) right before the cursor.
  const partial = useMemo(() => {
    const pos =
      cursorPos !== null && cursorPos <= text.length ? cursorPos : text.length;
    const before = text.slice(0, pos);
    const after = text.slice(pos);
    const m = before.match(
      /(?:\$?\{\{\s*|\$\{\s*|(?<!\{)\{\s*)([a-zA-Z0-9_.\-]*)$/,
    );
    if (!m) return null;
    const start = before.length - m[0].length;
    // Consume any immediately following auto-closed `}` or `}}` after the cursor
    // so insertion NEVER produces `{{test_data.key}` or `{{test_data.key}}}}`.
    const restAfter = after.replace(/^\s*\}+/, "");
    return {
      query: m[1] ?? "",
      prefixText: before.slice(0, start),
      restAfter,
    };
  }, [text, cursorPos]);

  const options = useMemo(() => {
    if (!partial) return [];
    const q = partial.query.toLowerCase();
    return variables
      .filter((v) => v.key.toLowerCase().includes(q))
      .slice(0, 10)
      .map((v) => {
        const tokenStr = `{{${v.key}}}`;
        return {
          value: `${partial.prefixText}${tokenStr}${partial.restAfter}`,
          nextCursor: partial.prefixText.length + tokenStr.length,
          label: (
            <span>
              <code>{tokenStr}</code>
              {v.value && (
                <Typography.Text
                  type="secondary"
                  style={{ marginLeft: 8, fontSize: 11 }}
                >
                  = {v.value.length > 24 ? `${v.value.slice(0, 24)}…` : v.value}
                </Typography.Text>
              )}
            </span>
          ),
        };
      });
  }, [partial, variables]);

  return (
    <AutoComplete
      value={text}
      onChange={(v) => {
        const next = v ?? "";
        setText(next);
        requestAnimationFrame(syncCursor);
      }}
      onSelect={(v, option) => {
        setText(v);
        const nextPos = (option as { nextCursor?: number }).nextCursor ?? v.length;
        setCursorPos(nextPos);
        requestAnimationFrame(() => {
          const el = inputRef.current?.input;
          if (el) {
            el.focus();
            el.setSelectionRange(nextPos, nextPos);
          }
        });
      }}
      options={options}
      style={{ width: "100%" }}
      open={Boolean(partial) && options.length > 0}
    >
      <Input
        ref={inputRef}
        placeholder={placeholder}
        size={size}
        onClick={syncCursor}
        onKeyUp={syncCursor}
        onSelect={syncCursor}
      />
    </AutoComplete>
  );
}
