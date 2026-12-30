import { apiClient } from "@/api/client";

export type RunnerProfileMode = "core_only" | "compact_ai" | "full_ai";
export type RunnerStatus = "online" | "busy" | "offline" | "disabled";

export interface RunnerNode {
  is_shared?: boolean;
  created_by_id?: string | null;
  id: string;
  workspace_id: string | null;
  name: string;
  token_prefix: string;
  profile_mode: RunnerProfileMode;
  status: RunnerStatus;
  hostname: string | null;
  os_info: string | null;
  chip_name: string | null;
  ram_gb: number | null;
  capabilities_json: Record<string, unknown> | null;
  supported_modes: string[];
  current_run_id: string | null;
  last_heartbeat_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface RunnerNodeCreated extends RunnerNode {
  token: string;
  pairing_uri: string;
  server_url: string;
}

export interface RunnerCreatePayload {
  name: string;
  profile_mode?: RunnerProfileMode | string;
  workspace_id?: string | null;
}

export interface RunnerUpdatePayload {
  name?: string;
  profile_mode?: RunnerProfileMode | string;
  is_shared?: boolean;
  is_active?: boolean;
}

export function isRunnerOnline(node: RunnerNode): boolean {
  return node.is_active !== false && (node.status === "online" || node.status === "busy");
}

export function runnerSupportsAi(node: RunnerNode): boolean {
  if (Array.isArray(node.supported_modes) && node.supported_modes.length > 0) {
    return node.supported_modes.some(
      (m) => m === "llm_only" || m === "ai" || m === "ai_only" || m === "hybrid",
    );
  }
  return node.profile_mode === "compact_ai" || node.profile_mode === "full_ai";
}

export async function listRunners(workspaceId?: string | null): Promise<RunnerNode[]> {
  try {
    const params = workspaceId ? { workspace_id: workspaceId } : undefined;
    const { data } = await apiClient.get<RunnerNode[] | { items?: RunnerNode[] }>(
      "/api/runners",
      params ? { params } : undefined,
    );
    if (Array.isArray(data)) return data;
    if (data && typeof data === "object" && Array.isArray(data.items)) {
      return data.items;
    }
    return [];
  } catch (err: unknown) {
    const status = (err as { response?: { status?: number } })?.response?.status;
    if (status === 404) {
      return [];
    }
    throw err;
  }
}

export async function createRunner(
  payload: RunnerCreatePayload,
): Promise<RunnerNodeCreated> {
  const { data } = await apiClient.post<RunnerNodeCreated>("/api/runners", payload);
  return data;
}

export async function updateRunner(
  id: string,
  payload: RunnerUpdatePayload,
): Promise<RunnerNode> {
  const { data } = await apiClient.patch<RunnerNode>(`/api/runners/${id}`, payload);
  return data;
}

export async function deleteRunner(id: string): Promise<void> {
  await apiClient.delete(`/api/runners/${id}`);
}
