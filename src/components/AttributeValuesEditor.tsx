import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Card,
  DatePicker,
  Input,
  InputNumber,
  Select,
  Skeleton,
  Space,
  Switch,
  Tag,
  Typography,
  theme,
} from "antd";
import dayjs from "dayjs";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import {
  listAttributes,
  listAttributeValues,
  setAttributeValue,
} from "@/api/attributes";
import { listDictionaryItems } from "@/api/customDictionaries";
import { listMembers } from "@/api/workspaces";
import { EmptyState } from "@/components/EmptyState";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useWorkspaceStore } from "@/store/workspace";
import type { AttributeRead, AttributeValueRead } from "@/types";
import { notify } from "@/utils/notify";
import { useTagColorProps } from "@/utils/tagColor";
import { buildTree } from "@/utils/tree";

interface Props {
  entityType: "workspace" | "user_workspace";
  entityId: string;
  workspaceId?: string;
}

export function AttributeValuesEditor({
  entityType,
  entityId,
  workspaceId,
}: Props) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const currentWs = useWorkspaceStore((s) => s.current);
  const resolvedWorkspaceId =
    workspaceId ??
    (entityType === "workspace" ? entityId : currentWs?.id) ??
    null;

  const attrsQ = useQuery({
    queryKey: ["attributes-for", entityType],
    queryFn: () => listAttributes(entityType),
  });

  const valsQ = useQuery({
    queryKey: ["attribute-values", entityType, entityId],
    queryFn: () => listAttributeValues(entityType, entityId),
    enabled: Boolean(entityId),
  });

  const setM = useMutation({
    mutationFn: setAttributeValue,
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: ["attribute-values", entityType, entityId],
      });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("attributeValues.saveFailed");
      notify.error(detail);
    },
  });

  const membersQ = useQuery({
    queryKey: ["workspace-members", resolvedWorkspaceId ?? "none"],
    queryFn: () =>
      resolvedWorkspaceId
        ? listMembers(resolvedWorkspaceId)
        : Promise.resolve([]),
    enabled:
      Boolean(resolvedWorkspaceId) &&
      (attrsQ.data ?? []).some((a) => a.data_type === "member"),
  });

  const memberUsers = useMemo(
    () =>
      (membersQ.data ?? []).map((m) => ({
        id: m.user_id,
        email: m.user_email,
      })),
    [membersQ.data],
  );

  const valuesByAttrId = useMemo(() => {
    const m = new Map<string, AttributeValueRead>();
    for (const v of valsQ.data ?? []) m.set(v.attribute_id, v);
    return m;
  }, [valsQ.data]);

  const treeData = useMemo(() => {
    if (!attrsQ.data) return [];
    return buildTree(attrsQ.data);
  }, [attrsQ.data]);

  if (attrsQ.isLoading || valsQ.isLoading) {
    return <Skeleton active paragraph={{ rows: 4 }} />;
  }

  if (attrsQ.isError || valsQ.isError) {
    return (
      <QueryErrorAlert
        error={attrsQ.error || valsQ.error}
        onRetry={() => {
          void attrsQ.refetch();
          void valsQ.refetch();
        }}
      />
    );
  }

  const realAttrs = (attrsQ.data ?? []).filter((a) => !a.is_group);
  if (realAttrs.length === 0) {
    return (
      <EmptyState
        compact
        title={t("attributeValues.emptyTitle")}
        description={t("attributeValues.emptyDesc")}
      />
    );
  }

  const missingRequired = realAttrs.filter((a) => {
    if (!a.is_required) return false;
    const v = valuesByAttrId.get(a.id)?.value ?? a.default_value ?? null;
    return (
      v === null ||
      v === undefined ||
      v === "" ||
      (Array.isArray(v) && v.length === 0)
    );
  });

  function commit(attr: AttributeRead, value: unknown) {
    setM.mutate({
      attribute_id: attr.id,
      entity_type: entityType,
      entity_id: entityId,
      value,
    });
  }

  return (
    <div>
      {missingRequired.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          title={t("attributeValues.missingRequiredTitle", {
            count: missingRequired.length,
          })}
          description={missingRequired.map((a) => a.name).join(", ")}
        />
      )}
      {treeData.map((node) => (
        <AttributeNode
          key={node.item.id}
          node={node}
          valuesByAttrId={valuesByAttrId}
          users={memberUsers}
          onCommit={commit}
        />
      ))}
    </div>
  );
}

interface TreeNodeShape {
  item: AttributeRead;
  children: TreeNodeShape[];
}

function AttributeNode({
  node,
  valuesByAttrId,
  users,
  onCommit,
  depth = 0,
}: {
  node: TreeNodeShape;
  valuesByAttrId: Map<string, AttributeValueRead>;
  users: { id: string; email: string }[];
  onCommit: (attr: AttributeRead, value: unknown) => void;
  depth?: number;
}) {
  const attr = node.item;
  const { token } = theme.useToken();
  const tagColorProps = useTagColorProps();

  if (attr.is_group) {
    return (
      <Card
        size="small"
        title={
          <Space>
            <Typography.Text strong>{attr.name}</Typography.Text>
            {attr.description && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                {attr.description}
              </Typography.Text>
            )}
          </Space>
        }
        style={{ marginBottom: 12, marginLeft: depth * 16 }}
      >
        {node.children.map((c) => (
          <AttributeNode
            key={c.item.id}
            node={c}
            valuesByAttrId={valuesByAttrId}
            users={users}
            onCommit={onCommit}
            depth={depth + 1}
          />
        ))}
      </Card>
    );
  }

  const valueRow = valuesByAttrId.get(attr.id);
  const currentValue = valueRow?.value ?? attr.default_value ?? null;
  const isEmpty =
    currentValue === null ||
    currentValue === undefined ||
    currentValue === "" ||
    (Array.isArray(currentValue) && currentValue.length === 0);
  const requiredMissing = attr.is_required && isEmpty;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        flexWrap: "wrap",
        gap: 12,
        padding: "6px 0",
        background: requiredMissing ? token.colorErrorBg : undefined,
        borderRadius: 4,
        paddingLeft: requiredMissing ? 8 : 0,
        paddingRight: requiredMissing ? 8 : 0,
        marginLeft: depth * 16,
      }}
    >
      <div style={{ minWidth: 190, flex: "0 1 200px" }}>
        <Typography.Text>{attr.name}</Typography.Text>
        {attr.is_required && (
          <Tag {...tagColorProps("red", { marginLeft: 6, marginRight: 0 })}>
            *
          </Tag>
        )}
        <Typography.Text
          type="secondary"
          style={{ fontSize: 11, display: "block" }}
        >
          {attr.description || <em>{attr.code}</em>}
        </Typography.Text>
      </div>
      <div style={{ flex: "1 1 220px", minWidth: 0 }}>
        <ValueInput
          attr={attr}
          value={currentValue}
          users={users}
          onChange={(v) => onCommit(attr, v)}
        />
      </div>
    </div>
  );
}

function ValueInput({
  attr,
  value,
  users,
  onChange,
}: {
  attr: AttributeRead;
  value: unknown;
  users: { id: string; email: string }[];
  onChange: (v: unknown) => void;
}) {
  const { t } = useTranslation();

  switch (attr.data_type) {
    case "boolean":
      return (
        <Switch
          checked={!!value}
          aria-label={attr.name}
          onChange={(checked) => onChange(checked)}
        />
      );

    case "number":
      return (
        <InputNumber
          value={(value as number) ?? null}
          aria-label={attr.name}
          onChange={(v) => onChange(v ?? null)}
          style={{ width: "100%" }}
        />
      );

    case "enum":
      if (attr.source_dictionary_id) {
        return (
          <DictItemSelect
            dictId={attr.source_dictionary_id}
            ariaLabel={attr.name}
            value={(value as string) ?? null}
            onChange={onChange}
          />
        );
      }
      return (
        <Select
          allowClear
          aria-label={attr.name}
          placeholder={t("attributeValues.selectPlaceholder")}
          value={(value as string) ?? null}
          onChange={(v) => onChange(v ?? null)}
          options={(attr.enum_values ?? []).map((v) => ({
            value: v,
            label: v,
          }))}
          style={{ width: "100%" }}
        />
      );

    case "date":
      return (
        <DatePicker
          aria-label={attr.name}
          value={value ? dayjs(value as string) : null}
          onChange={(d) => onChange(d ? d.toISOString() : null)}
          showTime
          style={{ width: "100%" }}
        />
      );

    case "link":
      return (
        <DebouncedTextInput
          ariaLabel={attr.name}
          value={(value as string) ?? ""}
          onCommit={onChange}
          placeholder={t("attributeValues.linkPlaceholder")}
          validateLink
        />
      );

    case "member":
      return (
        <Select
          showSearch={{
            filterOption: (input, option) =>
              String(option?.label ?? "")
                .toLowerCase()
                .includes(input.toLowerCase()),
          }}
          allowClear
          aria-label={attr.name}
          placeholder={t("attributeValues.selectPlaceholder")}
          value={(value as string) ?? null}
          onChange={(v) => onChange(v ?? null)}
          options={users.map((u) => ({ value: u.id, label: u.email }))}
          style={{ width: "100%" }}
        />
      );

    case "string":
    default:
      return (
        <DebouncedTextInput
          ariaLabel={attr.name}
          value={(value as string) ?? ""}
          onCommit={onChange}
        />
      );
  }
}

function DebouncedTextInput({
  value,
  onCommit,
  placeholder,
  ariaLabel,
  validateLink = false,
}: {
  value: string;
  onCommit: (v: string | null) => void;
  placeholder?: string;
  ariaLabel: string;
  validateLink?: boolean;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string>(value);
  const [focused, setFocused] = useState(false);
  const timerRef = useRef<number | null>(null);
  const lastCommittedRef = useRef<string | null>(value || null);

  useEffect(() => {
    lastCommittedRef.current = value || null;
    if (!focused) {
      setDraft(value);
    }
  }, [value, focused]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const flush = (raw: string) => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const normalized = raw || null;
    if (normalized !== lastCommittedRef.current) {
      lastCommittedRef.current = normalized;
      onCommit(normalized);
    }
  };

  return (
    <Input
      value={draft}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onFocus={() => setFocused(true)}
      onChange={(e) => {
        const next = e.target.value;
        setDraft(next);
        if (timerRef.current !== null) {
          window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          const normalized = next || null;
          if (normalized !== lastCommittedRef.current) {
            lastCommittedRef.current = normalized;
            onCommit(normalized);
          }
        }, 400);
      }}
      onPressEnter={(e) => {
        flush(e.currentTarget.value);
      }}
      onBlur={(e) => {
        setFocused(false);
        const raw = e.target.value;
        if (validateLink) {
          const trimmed = raw.trim();
          if (trimmed && !/^https?:\/\//.test(trimmed)) {
            notify.warning(t("attributeValues.invalidLinkWarning"));
          }
        }
        flush(raw);
      }}
    />
  );
}

function DictItemSelect({
  dictId,
  ariaLabel,
  value,
  onChange,
}: {
  dictId: string;
  ariaLabel: string;
  value: string | null;
  onChange: (v: unknown) => void;
}) {
  const { t } = useTranslation();
  const itemsQ = useQuery({
    queryKey: ["custom-dict-items", dictId],
    queryFn: () => listDictionaryItems(dictId),
  });

  const options = useMemo(() => {
    if (!itemsQ.data) return [];
    const hierarchical = itemsQ.data.some((it) => it.parent_id);
    if (!hierarchical) {
      return itemsQ.data
        .filter((it) => !it.is_group)
        .map((it) => ({ value: it.id, label: it.name }));
    }
    const tree = buildTree(itemsQ.data);
    const opts: { value: string; label: string; disabled?: boolean }[] = [];
    function walk(
      nodes: {
        item: { id: string; name: string; is_group: boolean };
        children?: unknown[];
      }[],
      depth: number,
    ) {
      for (const n of nodes) {
        opts.push({
          value: n.item.id,
          label: `${"—".repeat(depth)} ${n.item.name}`.trim(),
          disabled: n.item.is_group,
        });
        if (n.children) walk(n.children as never, depth + 1);
      }
    }
    walk(tree as never, 0);
    return opts;
  }, [itemsQ.data]);

  return (
    <Select
      showSearch={{
        filterOption: (input, option) =>
          String(option?.label ?? "")
            .toLowerCase()
            .includes(input.toLowerCase()),
      }}
      allowClear
      aria-label={ariaLabel}
      placeholder={t("attributeValues.selectPlaceholder")}
      value={value}
      onChange={(v) => onChange(v ?? null)}
      loading={itemsQ.isLoading}
      options={options}
      style={{ width: "100%" }}
    />
  );
}
