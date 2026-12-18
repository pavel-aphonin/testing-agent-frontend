import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Sync a string state slice (tab, filter, search query, page, mode) with URL query params
 * so browser Refresh (F5), Back/Forward, and deep links always preserve context.
 */
export function useUrlParam(
  key: string,
  defaultValue: string = "",
  options?: { replace?: boolean },
): [string, (next: string | null | undefined) => void] {
  const [searchParams, setSearchParams] = useSearchParams();
  const value = searchParams.get(key) ?? defaultValue;
  const replace = options?.replace ?? false;

  const setValue = useCallback(
    (next: string | null | undefined) => {
      setSearchParams(
        (prev) => {
          const copy = new URLSearchParams(prev);
          const clean = (next ?? "").trim();
          if (!clean || clean === defaultValue) {
            copy.delete(key);
          } else {
            copy.set(key, clean);
          }
          return copy;
        },
        { replace },
      );
    },
    [defaultValue, key, replace, setSearchParams],
  );

  return [value, setValue];
}
