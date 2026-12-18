import { ReloadOutlined, SettingOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Checkbox, Dropdown, Space, Table } from "antd";
import type { ColumnsType, TablePaginationConfig, TableProps } from "antd/es/table";
import type React from "react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { getTablePrefs, setTablePrefs } from "@/api/tablePrefs";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { notify } from "@/utils/notify";

export interface DataTableColumn<T> {
  key: string;
  title: string;
  dataIndex?: keyof T | string;
  width?: number | string;
  minWidth?: number;
  /** When true, column is included in the user-visible setting toggle. */
  toggleable?: boolean;
  /** When false, column is hidden by default (user can show it). */
  defaultVisible?: boolean;
  /** Pass through to AntD Column. */
  render?: (value: unknown, record: T, index: number) => React.ReactNode;
  sorter?: boolean | ((a: T, b: T) => number);
  filters?: { text: string; value: string | number | boolean }[];
  onFilter?: (value: string | number | boolean, record: T) => boolean;
  ellipsis?: boolean | { showTitle?: boolean };
  fixed?: "left" | "right";
  align?: "left" | "center" | "right";
}

interface Props<T> extends Omit<TableProps<T>, "columns"> {
  /** Stable storage key, e.g. "runs", "users", "dict.roles" */
  tableKey: string;
  columns: DataTableColumn<T>[];
  /** When true, renders the column-settings dropdown above the table. */
  showColumnSettings?: boolean;
  /** Left-aligned toolbar slot above the table (search, quick filters). */
  leftToolbar?: React.ReactNode;
  /** Extra toolbar slot above the table (right side, next to Columns). */
  toolbar?: React.ReactNode;
  /** Optional query error to surface cleanly above the table. */
  error?: unknown;
  /** Optional retry callback for query error banner. */
  onRetry?: () => void;
  /**
   * Fit all visible columns inside 100% of the container width using
   * `tableLayout="fixed"` without forcing `{ x: "max-content" }` or
   * sticky right-column overlap.
   */
  fitContainer?: boolean;
}

export function DataTable<T extends object>({
  tableKey,
  columns,
  showColumnSettings = true,
  leftToolbar,
  toolbar,
  error,
  onRetry,
  fitContainer = false,
  tableLayout,
  scroll,
  pagination,
  ...rest
}: Props<T>) {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith("en");
  const qc = useQueryClient();
  const prefsQ = useQuery({
    queryKey: ["table-prefs", tableKey],
    queryFn: () => getTablePrefs(tableKey),
    staleTime: 5 * 60_000,
  });

  const defaultVisible = useMemo(
    () => columns.filter((c) => c.defaultVisible !== false).map((c) => c.key),
    [columns],
  );

  const [visibleCols, setVisibleCols] = useState<string[] | null>(null);

  useEffect(() => {
    if (prefsQ.data) {
      const saved = prefsQ.data.visible_columns;
      setVisibleCols(saved && saved.length > 0 ? saved : defaultVisible);
    } else if (!prefsQ.isLoading) {
      setVisibleCols(defaultVisible);
    }
  }, [prefsQ.data, prefsQ.isLoading, defaultVisible]);

  const setPrefsM = useMutation({
    mutationFn: (cols: string[]) =>
      setTablePrefs(tableKey, { ...prefsQ.data, visible_columns: cols }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["table-prefs", tableKey] }),
    onError: () =>
      notify.error(
        t("dataTable.savePrefsError", {
          defaultValue: isEn
            ? "Failed to save column preferences"
            : "Не удалось сохранить настройки колонок",
        }),
      ),
  });

  const rawVisible = visibleCols && visibleCols.length > 0 ? visibleCols : defaultVisible;
  const visibleSet = new Set(rawVisible);
  const visibleColumns = columns.filter((c) => visibleSet.has(c.key));
  const safeVisibleColumns = visibleColumns.length > 0 ? visibleColumns : columns;

  const rawFitSum = safeVisibleColumns.reduce(
    (acc, c) => acc + (typeof c.width === "number" ? c.width : 150),
    0,
  );
  const minFitScrollX =
    rawFitSum <= 0 ? undefined : rawFitSum <= 880 ? rawFitSum : 860;

  const effectiveScroll = fitContainer
    ? (scroll ?? (minFitScrollX ? { x: minFitScrollX } : undefined))
    : (scroll ?? { x: "max-content" });
  const hasHorizontalScroll = Boolean(
    effectiveScroll && "x" in effectiveScroll && effectiveScroll.x,
  );

  const filteredColumns = safeVisibleColumns.map((c) => {
    const useMinWidth = !fitContainer && Boolean(c.minWidth);
    return {
      key: c.key,
      title: c.title,
      dataIndex: c.dataIndex as any,
      width: c.width,
      minWidth: fitContainer ? undefined : c.minWidth,
      align: c.align,
      render: c.render,
      sorter: c.sorter,
      filters: c.filters as any,
      onFilter: c.onFilter as any,
      ellipsis: c.ellipsis,
      fixed: hasHorizontalScroll ? c.fixed : undefined,
      onHeaderCell: () => ({
        style: {
          whiteSpace: "nowrap" as const,
          ...(useMinWidth ? { minWidth: c.minWidth } : {}),
        },
      }),
      ...(useMinWidth
        ? {
            onCell: () => ({
              style: { minWidth: c.minWidth },
            }),
          }
        : {}),
    };
  }) as ColumnsType<T>;

  const toggleableCols = columns.filter((c) => c.toggleable !== false);
  const checkedToggleableCount = toggleableCols.filter((c) => visibleSet.has(c.key)).length;

  function toggleColumn(key: string, checked: boolean) {
    if (!checked && checkedToggleableCount <= 1) {
      return;
    }
    const next = checked
      ? [...rawVisible, key]
      : rawVisible.filter((k) => k !== key);
    if (next.length === 0) return;
    setVisibleCols(next);
    setPrefsM.mutate(next);
  }

  function resetColumns() {
    setVisibleCols(defaultVisible);
    setPrefsM.mutate(defaultVisible);
  }

  const settingsItems = [
    ...toggleableCols.map((c) => {
      const isChecked = visibleSet.has(c.key);
      const isLastVisible = isChecked && checkedToggleableCount <= 1;
      return {
        key: c.key,
        label: (
          <Checkbox
            checked={isChecked}
            disabled={isLastVisible}
            onChange={(e) => toggleColumn(c.key, e.target.checked)}
            onClick={(e) => e.stopPropagation()}
          >
            {c.title}
          </Checkbox>
        ),
      };
    }),
    { type: "divider" as const },
    {
      key: "__reset__",
      icon: <ReloadOutlined />,
      label: t("dataTable.resetDefault", {
        defaultValue: isEn ? "Reset to default" : "Сбросить по умолчанию",
      }),
      onClick: () => resetColumns(),
    },
  ];

  const resolvedPagination: false | TablePaginationConfig = useMemo(() => {
    if (pagination === false) return false;
    const base: TablePaginationConfig = {
      defaultPageSize: 20,
      showSizeChanger: true,
      pageSizeOptions: [10, 20, 50, 100],
      showTotal: (tot, [a, b]) =>
        t("dataTable.rangeOf", {
          from: a,
          to: b,
          total: tot,
          defaultValue: isEn ? `${a}–${b} of ${tot}` : `${a}–${b} из ${tot}`,
        }),
    };
    return pagination ? { ...base, ...pagination } : base;
  }, [isEn, pagination, t]);

  const hasHeaderBar = Boolean(leftToolbar) || Boolean(toolbar) || showColumnSettings;
  const columnsBtnLabel = t("dataTable.columns", {
    defaultValue: isEn ? "Columns" : "Колонки",
  });

  return (
    <div style={{ width: "100%", minWidth: 0 }}>
      <QueryErrorAlert error={error} onRetry={onRetry} />
      {hasHeaderBar && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 8, flex: "1 1 auto", minWidth: 0 }}>
            {leftToolbar}
          </div>
          <Space wrap size={8} style={{ justifyContent: "flex-end" }}>
            {toolbar}
            {showColumnSettings && toggleableCols.length > 0 && (
              <Dropdown
                menu={{ items: settingsItems }}
                trigger={["click"]}
                placement="bottomRight"
              >
                <Button icon={<SettingOutlined />} aria-label={columnsBtnLabel}>
                  {columnsBtnLabel}
                </Button>
              </Dropdown>
            )}
          </Space>
        </div>
      )}
      <Table<T>
        columns={filteredColumns}
        tableLayout={tableLayout ?? (fitContainer ? "fixed" : undefined)}
        scroll={effectiveScroll}
        pagination={resolvedPagination}
        {...rest}
      />
    </div>
  );
}
