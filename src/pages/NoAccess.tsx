import { LockOutlined, ReloadOutlined, WarningOutlined } from "@ant-design/icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Modal, Spin, theme } from "antd";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { acceptInvitation, listMyInvitations } from "@/api/notifications";
import { useMyWorkspaces } from "@/components/WorkspaceSwitcher";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";
import "./workspace-status.css";

function Status({ kind, title, detail, action, children }: {
  kind: string; title: string; detail?: string; children?: ReactNode;
  action?: { text: string; run: () => void };
}) {
  const { token } = theme.useToken();
  return (
    <section className="mk-workspace-status" data-state={kind} role="status"
      style={{ background: token.colorBgContainer, borderColor: token.colorBorderSecondary }}>
      <span className="mk-access-icon" style={{ background: token.colorFillQuaternary, color: token.colorTextSecondary }}>
        {kind === "loading" ? <Spin /> : kind === "error" ? <WarningOutlined /> : <LockOutlined />}
      </span>
      <h1>{title}</h1>
      {detail && <p style={{ color: token.colorTextSecondary }}>{detail}</p>}
      {action && <Button type="primary" onClick={action.run}>{action.text}</Button>}
      {children}
    </section>
  );
}

export function NoAccess() {
  const { t } = useTranslation();
  const nav = useNavigate();
  return <Status kind="denied" title={t("noAccess.title")} detail={t("noAccess.subTitle")}
    action={{ text: t("noAccess.toDashboard"), run: () => nav("/dashboard") }} />;
}

export function WorkspaceGate({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation();
  const en = (i18n.resolvedLanguage || i18n.language).startsWith("en");
  const me = useAuthStore(s => s.user);
  const current = useWorkspaceStore(s => s.current);
  const qc = useQueryClient();
  const [show, setShow] = useState(false);
  const spaces = useMyWorkspaces();
  const selected = spaces.data?.find(w => w.id === current?.id);
  const invites = useQuery({
    queryKey: ["pending-invitations", me?.id],
    queryFn: () => listMyInvitations(true),
    enabled: spaces.data?.length === 0 && !!me,
  });
  const accept = useMutation({
    mutationFn: acceptInvitation,
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["my-workspaces"] });
      for (const name of ["pending-invitations", "notifications", "notif-unread-count"]) {
        void qc.invalidateQueries({ queryKey: [name] });
      }
      setShow(false);
    },
  });
  if (selected) return <>{children}</>;
  if ((!spaces.data && spaces.isError) || (!spaces.data?.length && invites.isError && !invites.data)) {
    return <Status kind="error" title={en ? "Couldn’t open the app" : "Не удалось открыть приложение"}
      detail={en ? "Check your connection and try again." : "Проверьте подключение к сети и попробуйте ещё раз."}
      action={{ text: en ? "Try again" : "Повторить", run: () => void (spaces.isError ? spaces.refetch() : invites.refetch()) }} />;
  }
  if (!spaces.data || spaces.data.length || invites.isPending) {
    return <Status kind="loading" title={en ? "Loading your workspace" : "Загружаем рабочее пространство"} />;
  }
  const pending = invites.data?.filter(i => i.invitee_user_id === me?.id && i.status === "pending") ?? [];
  return <Status kind={pending.length ? "pending" : "none"}
    title={pending.length ? en ? "Pending invitations" : "Ожидание приглашения" : en ? "No workspaces available" : "Нет доступных пространств"}
    detail={pending.length
      ? en ? "Review the invitation before joining the team." : "Откройте приглашение, чтобы присоединиться к команде."
      : en ? "Ask a workspace owner to invite you." : "Попросите владельца рабочего пространства пригласить вас в команду."}
    action={{ text: en ? "View invitations" : "К приглашениям", run: () => { setShow(true); void invites.refetch(); } }}>
    <Modal open={show} centered onCancel={() => setShow(false)} footer={null} title={en ? "Invitations" : "Приглашения"}>
      {pending.map(i => <div className="mk-pending-invite" key={i.id}>
        <div><strong>{i.workspace_name}</strong><br />{i.inviter_email}</div>
        <Button type="primary" disabled={accept.isPending} loading={accept.isPending && accept.variables === i.id}
          onClick={() => accept.mutate(i.id)}>{en ? "Accept" : "Принять"}</Button>
      </div>)}
      {invites.isError ? <p role="alert">{en ? "Couldn’t load invitations." : "Не удалось загрузить приглашения."}</p>
        : !pending.length && <p>{en ? "No pending invitations." : "Новых приглашений пока нет."}</p>}
      {accept.isError && <p role="alert">{en ? "Couldn’t accept the invitation. Refresh the list." : "Не удалось принять приглашение. Обновите список."}</p>}
      <Button loading={invites.isFetching || spaces.isFetching} icon={<ReloadOutlined />}
        onClick={() => { accept.reset(); void spaces.refetch(); void invites.refetch(); }} disabled={accept.isPending}>
        {en ? "Refresh" : "Обновить"}
      </Button>
    </Modal>
  </Status>;
}
