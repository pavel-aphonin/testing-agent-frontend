/**
 * Client for the /api/admin/system-prompts API (PER-111).
 *
 * Admin reads / patches the prompts that the worker uses to drive
 * goal-узлы (and, later, free exploration / RAG / etc). The worker
 * itself talks to /api/internal/system-prompts/{code} via its own
 * token — that endpoint is not exposed here.
 */

import { apiClient } from "@/api/client";
import type { SystemPromptRead, SystemPromptUpdate } from "@/types";

export async function listSystemPrompts(): Promise<SystemPromptRead[]> {
  const res = await apiClient.get<SystemPromptRead[]>(
    "/api/admin/system-prompts",
  );
  return res.data;
}

export async function getSystemPrompt(code: string): Promise<SystemPromptRead> {
  const res = await apiClient.get<SystemPromptRead>(
    `/api/admin/system-prompts/${encodeURIComponent(code)}`,
  );
  return res.data;
}

export async function updateSystemPrompt(
  code: string,
  payload: SystemPromptUpdate,
): Promise<SystemPromptRead> {
  const res = await apiClient.patch<SystemPromptRead>(
    `/api/admin/system-prompts/${encodeURIComponent(code)}`,
    payload,
  );
  return res.data;
}

export async function resetSystemPrompt(code: string): Promise<SystemPromptRead> {
  const res = await apiClient.post<SystemPromptRead>(
    `/api/admin/system-prompts/${encodeURIComponent(code)}/reset`,
  );
  return res.data;
}
