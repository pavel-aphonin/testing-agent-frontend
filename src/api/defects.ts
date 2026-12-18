import { apiClient } from "@/api/client";

export interface DefectRef {
  id?: string;
  code: string;
  name: string;
  color: string;
  description?: string;
  sort_order: number;
}

export interface DefectRead {
  id: string;
  run_id: string;
  step_idx: number | null;
  screen_id_hash: string | null;
  screen_name: string | null;
  /** Dictionary code (e.g. ``urgent``, ``high``, ``medium``, ``low``, or custom admin code). */
  priority: string;
  priority_ref: DefectRef;
  severity_ref: DefectRef;
  /** Triage lifecycle status code from ``defect-statuses`` dictionary (e.g. ``open``, ``confirmed``, ``false_positive``, ``resolved``). */
  status: string;
  status_ref?: DefectRef;
  kind: string;
  title: string;
  description: string;
  screenshot_path: string | null;
  external_ticket_id: string | null;
  llm_analysis_json: Record<string, unknown> | null;
  created_at: string;
}

function coerceDefectRef(raw: unknown, fallbackCode: string, fallbackName: string, fallbackColor: string, fallbackSort: number): DefectRef {
  if (raw && typeof raw === "object") {
    const r = raw as Record<string, unknown>;
    return {
      id: r.id ? String(r.id) : undefined,
      code: String(r.code ?? fallbackCode),
      name: String(r.name ?? r.code ?? fallbackName),
      color: String(r.color ?? fallbackColor),
      description: r.description ? String(r.description) : "",
      sort_order: typeof r.sort_order === "number" ? r.sort_order : fallbackSort,
    };
  }
  const str = typeof raw === "string" && raw.trim() ? raw.trim() : fallbackCode;
  return {
    code: str,
    name: str,
    color: fallbackColor,
    description: "",
    sort_order: fallbackSort,
  };
}

export async function listRunDefects(
  runId: string,
  filters?: { priority?: string; severity?: string; kind?: string; status?: string },
): Promise<DefectRead[]> {
  const params = new URLSearchParams();
  if (filters?.priority) params.set("priority", filters.priority);
  if (filters?.severity) params.set("severity", filters.severity);
  if (filters?.kind) params.set("kind", filters.kind);
  if (filters?.status) params.set("status", filters.status);
  const qs = params.toString();
  const { data } = await apiClient.get<Record<string, unknown>[]>(
    `/api/runs/${runId}/defects${qs ? `?${qs}` : ""}`,
  );
  return (data ?? []).map((item) => {
    const pRef = coerceDefectRef(item.priority, "medium", "Средний", "#faad14", 2);
    const sRef = coerceDefectRef(item.severity, "major", "Значимая", "#faad14", 2);
    const stRaw = item.status_ref ?? item.status;
    const stRef = coerceDefectRef(stRaw, "open", "Новый", "#1677ff", 1);
    const kindCode =
      typeof item.kind === "string"
        ? item.kind
        : item.kind && typeof item.kind === "object"
          ? String((item.kind as Record<string, unknown>).code ?? "functional")
          : "functional";
    return {
      ...(item as unknown as DefectRead),
      priority: pRef.code,
      priority_ref: pRef,
      severity_ref: sRef,
      status: stRef.code,
      status_ref: stRef,
      kind: kindCode,
    };
  });
}

export async function updateRunDefect(
  runId: string,
  defectId: string,
  payload: { status?: string; external_ticket_id?: string | null },
): Promise<DefectRead> {
  const { data } = await apiClient.patch<Record<string, unknown>>(
    `/api/runs/${runId}/defects/${defectId}`,
    payload,
  );
  const pRef = coerceDefectRef(data.priority, "medium", "Средний", "#faad14", 2);
  const sRef = coerceDefectRef(data.severity, "major", "Значимая", "#faad14", 2);
  const stRef = coerceDefectRef(data.status_ref ?? data.status, "open", "Новый", "#1677ff", 1);
  return {
    ...(data as unknown as DefectRead),
    priority: pRef.code,
    priority_ref: pRef,
    severity_ref: sRef,
    status: stRef.code,
    status_ref: stRef,
    kind: typeof data.kind === "string" ? data.kind : "functional",
  };
}
