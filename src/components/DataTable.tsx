import {
  ColumnChooser,
  normalizeColumns,
  type ColumnLayout,
} from "./ColumnChooser";
import { useAuthStore } from "@/store/auth";
import { TableOutlined, AppstoreOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Grid, Space, Table } from "antd";
import type {
  ColumnsType,
  TablePaginationConfig,
  TableProps,
} from "antd/es/table";
import type React from "react";
import { useMemo, useState } from "react";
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
  const [asTable, setAsTable] = useState(false);
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith(
    "en",
  );
  const qc = useQueryClient();
  const userId = useAuthStore((s) => s.user?.id);
  const queryKey = ["table-prefs", tableKey, userId];
  const prefsQ = useQuery({
    queryKey,
    queryFn: () => getTablePrefs(tableKey),
    staleTime: 5 * 60_000,
  });

  const defaultVisible = useMemo(
    () => columns.filter((c) => c.defaultVisible !== false).map((c) => c.key),
    [columns],
  );

  const layout = normalizeColumns(columns, defaultVisible, prefsQ.data ?? {});
  const setPrefsM = useMutation({
    mutationFn: (next: ColumnLayout) =>
      setTablePrefs(tableKey, { ...prefsQ.data, ...next }),
    onSuccess: (_, next) =>
      qc.setQueryData(queryKey, { ...prefsQ.data, ...next }),
    onError: () =>
      notify.error(
        t("dataTable.savePrefsError", {
          defaultValue: isEn
            ? "Failed to save column preferences"
            : "Не удалось сохранить настройки колонок",
        }),
      ),
  });

  const visibleColumns = layout.visible_columns.flatMap(
    (k) => columns.find((c) => c.key === k) ?? [],
  );
  const safeVisibleColumns =
    visibleColumns.length > 0 ? visibleColumns : columns;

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
      onCell: () => ({
        "data-column": c.title,
        "data-key": c.key,
        style: useMinWidth ? { minWidth: c.minWidth } : {},
      }),
    };
  }) as ColumnsType<T>;

  const toggleableCols = columns.filter((c) => c.toggleable !== false);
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

  const hasData = Boolean(rest.dataSource?.length);
  const hasHeaderBar =
    Boolean(leftToolbar) || Boolean(toolbar) || showColumnSettings;
  const cards =
    hasHeaderBar &&
    !asTable &&
    !rest.virtual &&
    !rest.expandable &&
    !rest.rowSelection &&
    !scroll?.y;
  const { md } = Grid.useBreakpoint();
  const columnsBtnLabel = t("dataTable.columns", {
    defaultValue: isEn ? "Columns" : "Колонки",
  });

  return (
    <div
      className="mk-data-table"
      data-table={tableKey}
      data-cards={cards}
      style={{ width: "100%", minWidth: 0 }}
    >
      <QueryErrorAlert error={error} onRetry={onRetry} />
      {hasHeaderBar && (
        <div
          className="mk-table-tools"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 12,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 8,
              flex: "1 1 auto",
              minWidth: 0,
            }}
          >
            {leftToolbar}
          </div>
          <Space wrap size={8} style={{ justifyContent: "flex-end" }}>
            {toolbar}
            {!rest.virtual &&
              !rest.expandable &&
              !rest.rowSelection &&
              !scroll?.y && (
                <Button
                  className="mk-view-toggle"
                  aria-pressed={asTable}
                  icon={asTable ? <AppstoreOutlined /> : <TableOutlined />}
                  onClick={() => setAsTable((value) => !value)}
                >
                  {asTable
                    ? isEn
                      ? "Cards"
                      : "Карточки"
                    : isEn
                      ? "Table"
                      : "Таблица"}
                </Button>
              )}
            {showColumnSettings && toggleableCols.length > 0 && (
              <ColumnChooser
                key={tableKey + "-" + userId}
                fields={columns}
                label={columnsBtnLabel}
                en={isEn}
                layout={layout}
                defaults={defaultVisible}
                busy={prefsQ.isLoading || setPrefsM.isPending}
                save={setPrefsM.mutateAsync}
              />
            )}
          </Space>
        </div>
      )}
      {(!error || hasData) && (
        <Table<T>
          columns={filteredColumns}
          tableLayout={tableLayout ?? (fitContainer ? "fixed" : undefined)}
          scroll={effectiveScroll}
          pagination={resolvedPagination}
          {...rest}
          showSorterTooltip={
            cards && md === false ? false : (rest.showSorterTooltip ?? true)
          }
          locale={
            rest.loading && !hasData
              ? {
                  ...rest.locale,
                  emptyText: (
                    <div style={{ minHeight: 112 }} aria-busy="true" />
                  ),
                }
              : rest.locale
          }
        />
      )}
    </div>
  );
}
