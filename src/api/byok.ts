import { trAccess } from "@/i18n/access";
import { apiClient } from "./client";
export type Model = {
  id: string;
  name: string;
  text: boolean;
  vision: boolean;
  embeddings: boolean;
};
export type Service = {
  id: string;
  name: string;
  url: string;
  auth: "bearer" | "x-api-key";
  state: "enabled" | "disabled" | "draft";
  models: Model[];
};
export type Connection = {
  id: string;
  node: string;
  service: string;
  label: string;
  suffix: string;
  generation: string;
};
export type Assignment = { connection: string; model: string };
export type Personal = {
  services: (Service & { allowed: boolean; roles: Record<string, string[]> })[];
  connections: Connection[];
  assignments: Record<string, Assignment>;
};
export type Rule = {
  scope: "group" | "workspace" | "user";
  subject: string;
  service: string | null;
  effect: "allow" | "deny" | "inherit";
};
export type Group = { id: string; name: string; members: string[] };
export type Target = { user: string; workspace: string; service: string };
export type Exemption = Target & {
  group: string;
  reason: string;
  expires: string;
  id: string;
  revoked: string | null;
};
export type Decision = {
  allowed: boolean;
  denied_by: string[];
  allowed_by: string[];
  exceptions: string[];
  default_allow: boolean;
};
export type Admin = {
  version: number;
  enabled: boolean;
  default_allow: boolean;
  services: Service[];
  groups: Group[];
  rules: Rule[];
  exceptions: Exemption[];
  users: { id: string; email: string }[];
  workspaces: { id: string; name: string }[];
  members: { user_id: string; workspace_id: string }[];
  history: {
    version: number;
    at: string;
    actor: string;
    event: { before: unknown; change: Record<string, unknown> };
  }[];
};
const root = "/api/byok";
export const personalUrl = (ws: string) => root + "/me/" + ws;
export const getAdmin = async () =>
  (await apiClient.get<Admin>(root + "/admin")).data;
export const getPersonal = async (ws: string) =>
  (await apiClient.get<Personal>(personalUrl(ws))).data;
export const change = async (
  version: number,
  operation: object,
  preview = false,
  signal?: AbortSignal,
) =>
  (
    await apiClient.post<{ decision: Decision; version: number }>(
      root + "/admin",
      { version, ...operation },
      { params: { preview }, signal },
    )
  ).data;
export const evaluate = async (target: Target) =>
  (await apiClient.post<Decision>(root + "/admin/evaluate", target)).data;
export async function localKey(
  op: "store" | "check" | "delete" | "import",
  workspace: string,
  connection: string,
  service: string,
  generation?: string,
  key?: string,
) {
  // No API tokens, storage, telemetry, or retries on this loopback channel.
  const reply = await fetch("http://127.0.0.1:48937/keys", {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: { "X-Markov-Local": "manage" },
    body: JSON.stringify({
      op,
      workspace,
      connection,
      service,
      generation,
      key,
    }),
    signal: AbortSignal.timeout(65000),
  });
  if (!reply.ok)
    throw Error(
      reply.status === 401
        ? trAccess("Ключ отклонён провайдером")
        : reply.status === 429
          ? trAccess("Слишком много запросов. Повторите позже.")
          : reply.status === 403
            ? trAccess(
                "Доступ запрещён. Проверьте пространство и подключение Mac.",
              )
            : trAccess(
                "Агент не смог проверить ключ или открыть Связку ключей.",
              ),
    );
  return (reply.status === 204 ? {} : await reply.json()) as {
    node: string;
    suffix: string;
    generation: string;
  };
}
