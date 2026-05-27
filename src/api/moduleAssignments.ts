// PER-194: client for /api/admin/module-assignments
//
// Backend always returns all 11 rows (the migration seeds them with
// ``llm_model_id=NULL``), so the page can render the full grid on
// any DB state without special-casing "empty list".

import { apiClient } from "@/api/client";
import type { ModuleAssignment, ModuleRole } from "@/types";

export async function listModuleAssignments(): Promise<ModuleAssignment[]> {
  const r = await apiClient.get<ModuleAssignment[]>(
    "/api/admin/module-assignments",
  );
  return r.data;
}

/** Assign or unassign a model on a role. Pass ``llm_model_id=null``
 *  to clear an assignment. */
export async function setModuleAssignment(
  role: ModuleRole,
  llmModelId: string | null,
): Promise<ModuleAssignment> {
  const r = await apiClient.put<ModuleAssignment>(
    `/api/admin/module-assignments/${role}`,
    { llm_model_id: llmModelId },
  );
  return r.data;
}
