import { apiClient } from "@/api/client";
import type {
  AppUploadResponse,
  BaselineSnapshotRead,
  Paginated,
  Run,
  RunCreate,
  RunCreateV2,
  RunResults,
} from "@/types";

export async function getDemoQuota() {
  const res = await apiClient.get<{ used: number; remaining: number; limit: number; reset_at: string }>("/api/runs/demo/quota");
  return res.data;
}

export type RunSortBy =
  | "created_at"
  | "finished_at"
  | "title"
  | "bundle_id"
  | "max_steps"
  | "status";

export type RunSortDir = "asc" | "desc";

export interface ListRunsParams {
  workspaceId?: string | null;
  /** 1-indexed. Defaults to backend's 1 when omitted. */
  page?: number;
  /** Defaults to backend's 50 when omitted; capped at 200. */
  perPage?: number;
  /** Case-insensitive search on title / bundle_id. */
  q?: string | null;
  /** Status filter (single, comma-separated, or 'active'). */
  status?: string | null;
  /** Exploration mode filter (ai, hybrid, mc). */
  mode?: string | null;
  /** Server-side sort field. */
  sortBy?: RunSortBy | string;
  /** Server-side sort direction. */
  sortDir?: RunSortDir | string;
}

/** PER-184: ``/api/runs`` now returns a ``Paginated<Run>`` envelope.
 *  Old callers that just want the rows can spread ``.items``; new code
 *  should read ``total`` / ``has_more`` to drive pagination UI.
 *
 *  The legacy single-arg ``listRuns(workspaceId)`` call shape is
 *  preserved by accepting either a string (treated as ``workspaceId``)
 *  or the params object — so pages that haven't been converted to the
 *  envelope yet keep compiling without a wave of changes.
 */
export async function listRuns(
  arg?: string | null | ListRunsParams,
): Promise<Paginated<Run>> {
  const params: Record<string, string | number> = {};
  if (typeof arg === "string") {
    if (arg) params.workspace_id = arg;
  } else if (arg) {
    if (arg.workspaceId) params.workspace_id = arg.workspaceId;
    if (arg.page !== undefined) params.page = arg.page;
    if (arg.perPage !== undefined) params.per_page = arg.perPage;
    if (arg.q && arg.q.trim()) params.q = arg.q.trim();
    if (arg.status && arg.status.trim()) params.status = arg.status.trim();
    if (arg.mode && arg.mode.trim()) params.mode = arg.mode.trim();
    if (arg.sortBy) params.sort_by = arg.sortBy;
    if (arg.sortDir) params.sort_dir = arg.sortDir;
  }
  const response = await apiClient.get<Paginated<Run>>("/api/runs", { params });
  return response.data;
}

export async function createRun(payload: RunCreate): Promise<Run> {
  const response = await apiClient.post<Run>("/api/runs", payload);
  return response.data;
}

export async function createRunV2(payload: RunCreateV2): Promise<Run> {
  const response = await apiClient.post<Run>("/api/runs/v2", payload);
  return response.data;
}

export async function listBaselineSnapshots(params?: {
  workspaceId?: string | null;
  bundleId?: string | null;
  platform?: string | null;
}): Promise<BaselineSnapshotRead[]> {
  const query: Record<string, string> = {};
  if (params?.workspaceId) query.workspace_id = params.workspaceId;
  if (params?.bundleId) query.bundle_id = params.bundleId;
  if (params?.platform) query.platform = params.platform;
  const response = await apiClient.get<BaselineSnapshotRead[]>(
    "/api/baseline-snapshots",
    { params: query },
  );
  return response.data;
}

export async function deleteBaselineSnapshot(id: string): Promise<void> {
  await apiClient.delete(`/api/baseline-snapshots/${id}`);
}

export async function listRecentUploads(): Promise<AppUploadResponse[]> {
  const response = await apiClient.get<AppUploadResponse[]>("/api/uploads/recent");
  return response.data;
}

export async function uploadApp(
  file: File,
  // PER-47: optional progress callback so the UI can render a percentage
  // instead of a static "loading" placeholder. Receives 0..100.
  onProgress?: (percent: number) => void,
): Promise<AppUploadResponse> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await apiClient.post<AppUploadResponse>(
    "/api/uploads/app",
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress: onProgress
        ? (e) => {
            // ``total`` is undefined when the server uses chunked transfer
            // encoding — fall back to "indeterminate" by passing 100 only
            // once the upload finishes (loaded === total === undefined).
            if (e.total) {
              onProgress(Math.round((e.loaded / e.total) * 100));
            }
          }
        : undefined,
    },
  );
  return response.data;
}

export async function getRun(id: string): Promise<Run> {
  const response = await apiClient.get<Run>(`/api/runs/${id}`);
  return response.data;
}

export async function getRunResults(id: string): Promise<RunResults> {
  const response = await apiClient.get<RunResults>(`/api/runs/${id}/results`);
  return response.data;
}

/* ── Screen elements (PER-38) ───────────────────────────────────── */

export interface ScreenElement {
  type?: string;
  label?: string;
  value?: string;
  test_id?: string;
  identifier?: string;
  frame?: { x?: number; y?: number; width?: number; height?: number } | number[];
  enabled?: boolean;
  // Worker may add more fields per-platform; keep open-ended.
  [key: string]: unknown;
}

export interface ScreenElementsResponse {
  screen_hash: string;
  name: string;
  screenshot_path: string | null;
  elements: ScreenElement[];
}

export async function getScreenElements(
  runId: string,
  screenHash: string,
): Promise<ScreenElementsResponse> {
  const r = await apiClient.get<ScreenElementsResponse>(
    `/api/runs/${runId}/screens/${screenHash}/elements`,
  );
  return r.data;
}

export async function deleteRun(id: string): Promise<void> {
  await apiClient.delete(`/api/runs/${id}`);
}

export async function cancelRun(id: string): Promise<void> {
  await apiClient.post(`/api/runs/${id}/cancel`);
}

/* ── Run diff (PER-27) ──────────────────────────────────────────── */

export type DiffPriorityField =
  | string
  | { code?: string; name?: string; color?: string | null }
  | null;

export interface RunDiffPayload {
  current_run_id: string;
  baseline_run_id: string;
  screens_added: { hash: string; name: string }[];
  screens_removed: { hash: string; name: string }[];
  edges_added: { source_hash: string; target_hash: string; action_type: string; success: boolean }[];
  edges_removed: { source_hash: string; target_hash: string; action_type: string; success: boolean }[];
  edges_changed: {
    source_hash: string; target_hash: string; action_type: string;
    old_success: boolean; new_success: boolean;
  }[];
  defects_new: { id: string; screen_name: string | null; priority: DiffPriorityField; kind: string; title: string }[];
  defects_resolved: { id: string; priority: DiffPriorityField; kind: string; title: string }[];
  defects_persisted: { id: string; priority: DiffPriorityField; kind: string; title: string }[];
  summary: Record<string, number>;
  error?: string;
}

export async function getRunDiff(
  currentId: string,
  againstId: string,
): Promise<RunDiffPayload> {
  const r = await apiClient.get<RunDiffPayload>(
    `/api/runs/${currentId}/diff`,
    { params: { against: againstId } },
  );
  return r.data;
}

/* ── Replay / start-from-screen (PER-40 / PER-41) ─────────────── */

export interface ReplayPathRequest {
  edge_ids: number[];
  app_file_id?: string | null;
  device_config_id?: string | null;
  mode?: string | null;
  continue_after_replay?: boolean;
}

export async function replayPath(
  sourceRunId: string,
  payload: ReplayPathRequest,
): Promise<Run> {
  const r = await apiClient.post<Run>(
    `/api/runs/${sourceRunId}/replay-path`,
    payload,
  );
  return r.data;
}

export interface StartFromScreenRequest {
  target_screen_hash: string;
  max_steps?: number;
  mode?: string | null;
  app_file_id?: string | null;
  device_config_id?: string | null;
}

export async function startFromScreen(
  sourceRunId: string,
  payload: StartFromScreenRequest,
): Promise<Run> {
  const r = await apiClient.post<Run>(
    `/api/runs/${sourceRunId}/start-from-screen`,
    payload,
  );
  return r.data;
}
