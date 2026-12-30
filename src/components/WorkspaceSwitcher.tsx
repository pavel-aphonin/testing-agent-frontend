import { CheckOutlined, AppstoreOutlined, ReloadOutlined, DownOutlined } from "@ant-design/icons";
import { useQuery } from "@tanstack/react-query";
import {
  Avatar,
  Button,
  Dropdown,
  Popover,
  Skeleton,
  Space,
  theme as antdTheme,
  Typography,
} from "antd";
import type { MenuProps } from "antd";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

import { myWorkspaces, workspaceLogoUrl } from "@/api/workspaces";
import { QueryErrorAlert } from "@/components/QueryErrorAlert";
import { useAuthStore } from "@/store/auth";
import { useWorkspaceStore } from "@/store/workspace";

/**
 * Maps workspace-specific detail routes to their clean list root so switching
 * workspaces never strands the user on a stale cross-workspace detail URL.
 */
export function resolveWorkspaceSwitchRedirect(pathname: string): string | null {
  if (pathname.startsWith("/dashboard/")) return "/dashboard";
  if (pathname.startsWith("/runs/")) return "/runs";
  if (pathname.startsWith("/scenarios/") || pathname.startsWith("/admin/scenarios/")) {
    return pathname.startsWith("/admin/scenarios/") ? "/scenarios" : "/scenarios";
  }
  return null;
}

export function useMyWorkspaces() {
  const token = useAuthStore(s => s.token);
  const userId = useAuthStore(s => s.user?.id);
  return useQuery({
    queryKey: ["my-workspaces", userId],
    queryFn: myWorkspaces,
    enabled: Boolean(token && userId),
    staleTime: 30_000,
  });
}

// Keep workspace selection active even while the mobile navigation is unmounted.
export function useWorkspaceSelection() {
  const { data: workspaces } = useMyWorkspaces();
  const current = useWorkspaceStore(s => s.current);
  const setCurrent = useWorkspaceStore(s => s.setCurrent);
  const location = useLocation();
  const navigate = useNavigate();

  // Auto-select first workspace if none selected
  useEffect(() => {
    if (!current && workspaces && workspaces.length > 0) {
      setCurrent(workspaces[0]);
    }
  }, [current, workspaces, setCurrent]);

  // If current workspace was removed from the list, deselect and exit stale detail routes
  useEffect(() => {
    if (!current || !workspaces) return;
    const fresh = workspaces.find((w) => w.id === current.id);
    if (fresh) {
      // A saved selection can outlive a workspace rename or logo change.
      if (fresh.name !== current.name || fresh.code !== current.code || fresh.logo_path !== current.logo_path) {
        setCurrent(fresh);
      }
    } else {
      setCurrent(workspaces.length > 0 ? workspaces[0] : null);
      const target = resolveWorkspaceSwitchRedirect(location.pathname);
      if (target) {
        navigate(target, { replace: true });
      }
    }
  }, [current, workspaces, setCurrent, location.pathname, navigate]);
}

/**
 * Workspace switcher in the top-left of the header bar.
 *
 * Shows current workspace name + a dropdown of all workspaces the user
 * belongs to. Clicking one switches the context — all scoped queries
 * (runs, scenarios, etc.) filter by this `workspace_id`, and workspace-specific
 * detail pages redirect cleanly to their list root.
 */
export function WorkspaceSwitcher() {
  const { t } = useTranslation();
  const current = useWorkspaceStore((s) => s.current);
  const setCurrent = useWorkspaceStore((s) => s.setCurrent);
  const { token } = antdTheme.useToken();
  const location = useLocation();
  const navigate = useNavigate();

  const {
    data: workspaces,
    isPending,
    isError,
    error,
    refetch,
  } = useMyWorkspaces();

  if (isError && !workspaces) {
    return (
      <Popover
        trigger={["hover", "click"]}
        placement="bottomLeft"
        content={
          <div style={{ maxWidth: 340 }}>
            <QueryErrorAlert
              error={error}
              onRetry={() => refetch()}
              title={t("workspaceSwitcher.loadFailedTitle", {
                defaultValue: "Не удалось загрузить рабочие пространства",
              })}
            />
          </div>
        }
      >
        <Button
          size="small"
          danger
          icon={<ReloadOutlined />}
          onClick={() => refetch()}
          aria-label={t("workspaceSwitcher.loadFailedTitle", {
            defaultValue: "Не удалось загрузить рабочие пространства",
          })}
          style={{ minHeight: 32, minWidth: 32 }}
        >
          {t("workspaceSwitcher.loadFailed", { defaultValue: "Ошибка пространств" })}
        </Button>
      </Popover>
    );
  }

  const items: MenuProps["items"] = [
    ...(workspaces ?? []).map((ws) => {
      const logoUrl = workspaceLogoUrl(ws.id, ws.logo_path);
      return {
        key: ws.id,
        label: (
          <Space>
            {ws.id === current?.id ? (
              <CheckOutlined />
            ) : logoUrl ? (
              <Avatar size={20} src={logoUrl} shape="square" />
            ) : (
              <AppstoreOutlined />
            )}
            <span>{ws.name}</span>
          </Space>
        ),
        onClick: () => {
          const isSwitching = current?.id !== ws.id;
          setCurrent(ws);
          if (isSwitching) {
            const target = resolveWorkspaceSwitchRedirect(location.pathname);
            if (target) {
              navigate(target, { replace: true });
            }
          }
        },
      };
    }),
  ];

  if (isPending && !current) {
    return (
      <Skeleton.Button
        active
        size="small"
        style={{ width: 136, height: 24, minWidth: 96 }}
      />
    );
  }

  if (!workspaces || workspaces.length === 0) {
    return (
      <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: "nowrap" }}>
        <AppstoreOutlined />{" "}
        {t("workspaceSwitcher.noWorkspaces", { defaultValue: "Нет пространств" })}
      </Typography.Text>
    );
  }

  const currentLabel =
    current?.name ??
    t("workspaceSwitcher.selectWorkspace", { defaultValue: "Выберите пространство" });

  return (
    <Dropdown
      classNames={{ root: "mk-switch-menu mk-workspace-options" }}
      menu={{ items, selectable: true, selectedKeys: current ? [current.id] : [] }}
      trigger={["click"]}
      autoFocus
      placement="bottomLeft"
    >
      <Button
        type="text"
        size="small"
        aria-label={t("workspaceSwitcher.switchAria", {
          name: currentLabel,
          defaultValue: `Рабочее пространство: ${currentLabel}`,
        })}
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          fontWeight: 590,
          fontSize: 15,
          color: token.colorText,
          maxWidth: "min(260px, 100%)",
          minWidth: 32,
          minHeight: 40,
        }}
      >
        {current && workspaceLogoUrl(current.id, current.logo_path) ? (
          <Avatar
            size={20}
            src={workspaceLogoUrl(current.id, current.logo_path)!}
            shape="square"
            style={{ flexShrink: 0 }}
          />
        ) : (
          <AppstoreOutlined style={{ fontSize: 16, color: token.colorPrimary, flexShrink: 0 }} />
        )}
        <span
          style={{
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
            minWidth: 0,
          }}
        >
          {currentLabel}
        </span>
        <DownOutlined style={{ fontSize: 10, color: token.colorTextTertiary, flexShrink: 0 }} />
      </Button>
    </Dropdown>
  );
}
