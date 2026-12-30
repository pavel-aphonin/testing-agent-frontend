import { EditOutlined as ChangeRoleIcon } from "@ant-design/icons";
import {changeMemberRole} from "@/api/workspaces";
import { ConfirmRemoval } from "@/components/ConfirmRemoval";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { EditorDrawer } from "@/components/EditorDrawer";
import { CompactCollection } from "@/components/CompactCollection";
import {
  DeleteOutlined,
  PlusOutlined,
  SearchOutlined,
  RightOutlined,
  FilterOutlined,
  TeamOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Dropdown,
  Drawer,
  Form,
  Input,
  Radio,
  Select,
  Space,
  Tooltip,
  Typography,
} from "antd";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { createInvitation } from "@/api/notifications";
import { listRoles } from "@/api/roles";
import {
  addMember,
  listInviteCandidates,
  listMembers,
  removeMember,
} from "@/api/workspaces";
import { AttributeValuesEditor } from "@/components/AttributeValuesEditor";
import { DataTable, type DataTableColumn } from "@/components/DataTable";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { useUrlParam } from "@/hooks/useUrlState";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import type { WorkspaceMemberRead } from "@/types";
import { notify } from "@/utils/notify";
export function WorkspaceMembers() {
  const { t, i18n } = useTranslation();
  const isEn = (i18n.resolvedLanguage || i18n.language || "ru").startsWith(
    "en",
  );
  const dateLocale = isEn ? "en-US" : "ru-RU";
  const ws = useWorkspaceStore((s) => s.current);
  const me = useAuthStore((s) => s.user);
  const qc = useQueryClient();
  const [roleFilter, setRoleFilter] = useUrlParam("role", "");

  const [searchQ, setSearchQ] = useUrlParam("q", "");
  const [modalOpen, setModalOpen] = useState(false);
  const [editRole,setEditRole]=useState<{member:WorkspaceMemberRead;role:"member"|"moderator"}|null>(null);
  const updateRole=useMutation({
    mutationFn: ({member,role}:NonNullable<typeof editRole>)=>changeMemberRole(member.workspace_id,member.user_id,role),
    onSuccess:(_, {member})=>{
      qc.invalidateQueries({queryKey:["ws-members",member.workspace_id]});
      setEditRole(null);
      notify.success(isEn?"Workspace role updated":"Роль в пространстве изменена");
    },
    onError:()=>notify.error(isEn?"Could not update the role. Refresh the member list.":"Не удалось изменить роль. Обновите список участников.")
  });
  const [attrMember, setAttrMember] = useState<WorkspaceMemberRead | null>(
    null,
  );

  const membersQ = useQuery({
    queryKey: ["ws-members", ws?.id ?? "none"],
    queryFn: () => (ws ? listMembers(ws.id) : Promise.resolve([])),
    enabled: Boolean(ws),
  });

  const canViewRolesDict = Boolean(
    me?.is_superuser || me?.permissions?.includes("dictionaries.view"),
  );
  const rolesQ = useQuery({
    queryKey: ["roles"],
    queryFn: listRoles,
    staleTime: 60_000,
    enabled: canViewRolesDict,
  });
  const roleNameByCode = new Map(
    (rolesQ.data ?? []).filter((r) => !r.is_group).map((r) => [r.code, r.name]),
  );

  const removeM = useMutation({
    mutationFn: ({ userId }: { userId: string }) =>
      ws ? removeMember(ws.id, userId) : Promise.reject(),
    onSuccess: () => {
      notify.success(t("workspaceMembers.removedToast"));
      qc.invalidateQueries({ queryKey: ["ws-members"] });
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const myMember = membersQ.data?.find((m) => m.user_id === me?.id);
  const canManage =
    myMember?.role === "owner" ||
    myMember?.role === "moderator" ||
    me?.permissions?.includes("users.manage");

  const resolveMemberRole = (role: string) => {
    const key = `workspaceMembers.roles.${role}`;
    if (isEn && i18n.exists(key)) return t(key);
    return roleNameByCode.get(role) ?? t(key, { defaultValue: role });
  };

  const filteredMembers = useMemo(() => {
    const rows = (membersQ.data ?? []).filter(
      (m) => !roleFilter || m.role === roleFilter,
    );
    const needle = searchQ.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((m) => {
      const roleLabel = (
        (isEn && i18n.exists(`workspaceMembers.roles.${m.role}`)
          ? t(`workspaceMembers.roles.${m.role}`)
          : (roleNameByCode.get(m.role) ??
            t(`workspaceMembers.roles.${m.role}`, { defaultValue: m.role }))) ||
        ""
      ).toLowerCase();
      return (
        m.user_email.toLowerCase().includes(needle) ||
        m.role.toLowerCase().includes(needle) ||
        roleLabel.includes(needle)
      );
    });
  }, [membersQ.data, roleFilter, searchQ, isEn, i18n, t, roleNameByCode]);

  if (!ws) {
    return (
      <EmptyState
        icon={<TeamOutlined />}
        title={t("workspaceMembers.selectWorkspace")}
        description={t("workspaceMembers.selectWorkspaceDesc")}
      />
    );
  }

  const columns: DataTableColumn<WorkspaceMemberRead>[] = [
    {
      title: isEn ? "Member" : "Участник",
      render: (value: unknown) => <strong>{String(value)}</strong>,
      dataIndex: "user_email",
      key: "user_email",
      minWidth: 220,
      sorter: (a, b) => a.user_email.localeCompare(b.user_email),
    },
    {
      title: t("workspaceMembers.columns.role"),
      dataIndex: "role",
      key: "role",
      width: "25%",
      sorter: (a, b) =>
        resolveMemberRole(a.role).localeCompare(resolveMemberRole(b.role)),
      render: (role: unknown) => resolveMemberRole(String(role ?? "")),
    },
    {
      title: isEn ? "Joined" : "Добавлен",
      dataIndex: "joined_at",
      key: "joined_at",
      width: "23%",
      sorter: (a, b) =>
        new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime(),
      render: (v: unknown) => (
        <Typography.Text
          type="secondary"
          title={new Date(String(v)).toLocaleString(dateLocale)}
        >
          {new Date(String(v)).toLocaleDateString(dateLocale, {
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </Typography.Text>
      ),
    },
    {
      title: t("workspaceMembers.columns.actions"),
      key: "actions",
      width: 188,
      fixed: "right",
      toggleable: false,
      render: (_: unknown, rec: WorkspaceMemberRead) => (
        <Space size={4}>
          <Tooltip title={t("workspaceMembers.memberAttributesTooltip")}>
            <Button
              size="small"
              type="link"
              icon={<RightOutlined />}
              iconPlacement="end"
              aria-label={t("workspaceMembers.memberAttributes", {
                email: rec.user_email,
              })}
              style={{ minWidth: 28, minHeight: 28 }}
              onClick={() => setAttrMember(rec)}
            >
              {isEn ? "Open" : "Открыть"}
            </Button>
          </Tooltip>
          {canManage && rec.role!=="owner" && rec.user_id!==me?.id && (
            <Button className="mk-role-change" type="text" size="small" icon={<ChangeRoleIcon/>}
              aria-label={(isEn?"Change role for ":"Изменить роль · ")+rec.user_email}
              onClick={()=>setEditRole({member:rec,role:rec.role==="moderator"?"moderator":"member"})}/>
          )}
          {canManage && rec.role !== "owner" && (
            <ConfirmRemoval
              title={t("workspaceMembers.removeConfirm", {
                email: rec.user_email,
              })}
              onConfirm={() => removeM.mutateAsync({ userId: rec.user_id })}
              okText={t("common.delete")}
              cancelText={t("common.cancel")}

            >
              <Tooltip title={t("common.delete")}>
                <Button
                  size="small"
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  aria-label={t("workspaceMembers.removeMember", {
                    email: rec.user_email,
                  })}
                  style={{ minWidth: 28, minHeight: 28 }}
                />
              </Tooltip>
            </ConfirmRemoval>
          )}
        </Space>
      ),
    },
  ];

  return (
    <>
      <CompactCollection
        title={isEn ? "Members" : "Участники"}
        subtitle={
          isEn
            ? "Manage access to workspace apps and runs."
            : "Управляйте доступом к приложениям и прогонам этого пространства."
        }
        target="/dashboard?profile=1"
        action={isEn ? "My profile" : "Мой профиль"}
        filtered={Boolean(searchQ || roleFilter)}
      >
        <PageHeader
          title={isEn ? "Members" : "Участники"}
          subtitle={
            isEn
              ? "Manage access to workspace apps and runs."
              : "Управляйте доступом к приложениям и прогонам этого пространства."
          }
          onRefresh={() =>
            qc.invalidateQueries({ queryKey: ["ws-members", ws.id] })
          }
          refreshLoading={membersQ.isFetching && !membersQ.isLoading}
          actions={
            canManage ? (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => setModalOpen(true)}
              >
                {t("workspaceMembers.addMember")}
              </Button>
            ) : undefined
          }
        />

        <DataTable<WorkspaceMemberRead>
          leftToolbar={
            <>
              <Input
                allowClear
                style={{ width: 298, maxWidth: "100%" }}
                prefix={<SearchOutlined />}
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={t("workspaceMembers.searchPlaceholder")}
                aria-label={t("workspaceMembers.searchPlaceholder")}
              />
              <Dropdown
                trigger={["click"]}
                menu={{
                  selectable: true,
                  selectedKeys: [roleFilter || "*"],
                  onClick: ({ key }) => setRoleFilter(key === "*" ? "" : key),
                  items: [
                    { key: "*", label: isEn ? "All roles" : "Все роли" },
                    ...Array.from(
                      new Set((membersQ.data ?? []).map((m) => m.role)),
                      (role) => ({ key: role, label: resolveMemberRole(role) }),
                    ),
                  ],
                }}
              >
                <Button icon={<FilterOutlined />}>
                  {roleFilter
                    ? resolveMemberRole(roleFilter)
                    : isEn
                      ? "Filters"
                      : "Фильтры"}
                </Button>
              </Dropdown>
            </>
          }
          tableKey="workspace.members"
          rowKey="id"
          columns={columns}
          dataSource={filteredMembers}
          loading={membersQ.isLoading}
          error={membersQ.error}
          onRetry={() => membersQ.refetch()}
          pagination={{ defaultPageSize: 20 }}
          scroll={{ x: "max-content" }}
          locale={{
            emptyText:
              searchQ.trim() || roleFilter ? (
                <EmptyState
                  icon={<TeamOutlined />}
                  title={t("workspaceMembers.noSearchResults")}
                  primaryAction={
                    <Button
                      onClick={() => {
                        setSearchQ("");
                        setRoleFilter("");
                      }}
                    >
                      {t("common.reset")}
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icon={<TeamOutlined />}
                  title={t("workspaceMembers.emptyTitle")}
                  description={t("workspaceMembers.emptyDesc")}
                  primaryAction={
                    canManage ? (
                      <Button
                        type="primary"
                        icon={<UserAddOutlined />}
                        onClick={() => setModalOpen(true)}
                      >
                        {t("workspaceMembers.addMember")}
                      </Button>
                    ) : undefined
                  }
                />
              ),
          }}
        />
      </CompactCollection>

      {editRole && editRole.member.workspace_id===ws.id && canManage && <EditorDrawer
        open title={isEn?"Change role":"Изменение роли"}
        onCancel={()=>setEditRole(null)} onOk={()=>updateRole.mutate(editRole)}
        disabled={editRole.role===editRole.member.role} confirmLoading={updateRole.isPending}
        okText={t("common.save")} cancelText={t("common.cancel")}>
        <Form layout="vertical">
          <Form.Item label={isEn?"Member":"Участник"}><Input readOnly value={editRole.member.user_email}/></Form.Item>
          <Form.Item label={t("workspaceMembers.workspaceRoleLabel")}>
            <Select className="mk-member-role" value={editRole.role} disabled={updateRole.isPending}
              onChange={role=>setEditRole({...editRole,role})}
              options={["member","moderator"].map(value=>({value,label:resolveMemberRole(value)}))}/>
          </Form.Item>
          <ConfirmRemoval title={t("workspaceMembers.removeConfirm",{email:editRole.member.user_email})}
            okText={t("common.delete")} cancelText={t("common.cancel")}
            onConfirm={async()=>{await removeM.mutateAsync({userId:editRole.member.user_id});setEditRole(null)}}>
            <Button danger disabled={updateRole.isPending} icon={<DeleteOutlined/>}>{isEn?"Remove member":"Исключить"}</Button>
          </ConfirmRemoval>
          <div className="mk-role-info">{isEn?"Only the role in this workspace changes. System permissions stay the same.":"Роль изменится только в этом пространстве. Системные права останутся прежними."}</div>
        </Form>
      </EditorDrawer>}
      <AddMemberModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        workspaceId={ws.id}
        existingUserIds={new Set(membersQ.data?.map((m) => m.user_id) ?? [])}
      />

      <Drawer
        title={
          attrMember
            ? t("workspaceMembers.attributesDrawerTitle", {
                email: attrMember.user_email,
              })
            : ""
        }
        open={Boolean(attrMember)}
        onClose={() => setAttrMember(null)}
        size={560}
        destroyOnHidden
      >
        {attrMember && (
          <AttributeValuesEditor
            entityType="user_workspace"
            entityId={attrMember.id}
            workspaceId={ws.id}
          />
        )}
      </Drawer>
    </>
  );
}

function AddMemberModal({
  open,
  onClose,
  workspaceId,
  existingUserIds,
}: {
  open: boolean;
  onClose: () => void;
  workspaceId: string;
  existingUserIds: Set<string>;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [form] = Form.useForm<{ user_id: string; role: string }>();
  const selectedUser = Form.useWatch("user_id", form);
  const [mode, setMode] = useState<"invite" | "direct">("invite");

  useEffect(() => {
    if (!open) {
      setMode("invite");
      form.resetFields();
    }
  }, [open, form]);

  const handleClose = () => {
    setMode("invite");
    form.resetFields();
    onClose();
  };

  const candidatesQ = useQuery({
    queryKey: ["ws-invite-candidates", workspaceId],
    queryFn: () => listInviteCandidates(workspaceId),
    enabled: open && Boolean(workspaceId),
  });

  const inviteM = useMutation({
    mutationFn: createInvitation,
    onSuccess: () => {
      notify.success(t("workspaceMembers.invitedToast"));
      qc.invalidateQueries({ queryKey: ["ws-members"] });
      qc.invalidateQueries({ queryKey: ["ws-invite-candidates", workspaceId] });
      handleClose();
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const addM = useMutation({
    mutationFn: (payload: { user_id: string; role: string }) =>
      addMember(workspaceId, payload),
    onSuccess: () => {
      notify.success(t("workspaceMembers.addedToast"));
      qc.invalidateQueries({ queryKey: ["ws-members"] });
      qc.invalidateQueries({ queryKey: ["ws-invite-candidates", workspaceId] });
      handleClose();
    },
    onError: (e: unknown) => {
      const detail =
        (e as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ?? t("common.error");
      notify.error(detail);
    },
  });

  const userOptions = (candidatesQ.data ?? [])
    .filter((u) => !existingUserIds.has(u.id))
    .map((u) => ({
      value: u.id,
      label: u.full_name ? `${u.full_name} (${u.email})` : u.email,
    }));

  function handleSubmit(values: { user_id: string; role: string }) {
    if (mode === "invite") {
      inviteM.mutate({
        workspace_id: workspaceId,
        invitee_user_id: values.user_id,
        role: values.role,
      });
    } else {
      addM.mutate({
        user_id: values.user_id,
        role: values.role,
      });
    }
  }

  return (
    <EditorDrawer
      title={t("workspaceMembers.addModalTitle")}
      open={open}
      onCancel={handleClose}
      onOk={() => form.submit()}
      okText={
        mode === "invite"
          ? t("workspaceMembers.inviteBtn")
          : t("workspaceMembers.addBtn")
      }
      cancelText={t("common.cancel")}
      disabled={!selectedUser || candidatesQ.isLoading || candidatesQ.isError}
      confirmLoading={inviteM.isPending || addM.isPending}
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        initialValues={{ role: "member" }}
      >
        <QueryErrorAlert error={candidatesQ.error} onRetry={()=>candidatesQ.refetch()}/>
        <Form.Item label={t("workspaceMembers.modeLabel")}>
          <Radio.Group
            value={mode}
            onChange={(e) => setMode(e.target.value)}
            aria-label={t("workspaceMembers.modeLabel")}
          >
            <Space orientation="vertical" size={6}>
              <Radio value="invite">
                <UserAddOutlined /> {t("workspaceMembers.modeInvite")}
              </Radio>
              <Radio value="direct">
                <PlusOutlined /> {t("workspaceMembers.modeDirect")}
              </Radio>
            </Space>
          </Radio.Group>
        </Form.Item>

        <Form.Item
          name="user_id"
          label={t("workspaceMembers.userLabel")}
          rules={[
            {
              required: true,
              message: t("workspaceMembers.userRequired"),
            },
          ]}
        >
          <Select
            autoFocus
            onBlur={() => { if (open && !form.getFieldValue("user_id")) void form.validateFields(["user_id"]).catch(() => undefined) }}
            showSearch={{
              filterOption: (input, option) =>
                String(option?.label ?? "")
                  .toLowerCase()
                  .includes(input.toLowerCase()),
            }}
            placeholder={t("workspaceMembers.userPlaceholder")}
            aria-label={t("workspaceMembers.userLabel")}
            options={userOptions}
            loading={candidatesQ.isLoading}
          />
        </Form.Item>

        <Form.Item name="role" label={t("workspaceMembers.workspaceRoleLabel")}>
          <Select
            aria-label={t("workspaceMembers.workspaceRoleLabel")}
            options={[
              { value: "member", label: t("workspaceMembers.roles.member") },
              {
                value: "moderator",
                label: t("workspaceMembers.roles.moderator"),
              },
            ]}
          />
        </Form.Item>
      </Form>
    </EditorDrawer>
  );
}
