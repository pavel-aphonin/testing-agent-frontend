import { apiClient } from "@/api/client";
import type {
  KnowledgeDocumentCreate,
  KnowledgeDocumentDetail,
  KnowledgeDocumentSummary,
  KnowledgeQuery,
  KnowledgeQueryResponse,
} from "@/types";

export interface KnowledgeQueryFullResponse extends KnowledgeQueryResponse {
  answer?: string | null;
  citations?: string[];
}

export async function listKnowledgeDocuments(
  workspaceId?: string | null,
): Promise<KnowledgeDocumentSummary[]> {
  const params = workspaceId ? { workspace_id: workspaceId } : {};
  const response = await apiClient.get<KnowledgeDocumentSummary[]>(
    "/api/admin/knowledge/documents",
    { params },
  );
  return response.data;
}

export async function getKnowledgeDocument(
  id: string,
): Promise<KnowledgeDocumentDetail> {
  const response = await apiClient.get<KnowledgeDocumentDetail>(
    `/api/admin/knowledge/documents/${id}`,
  );
  return response.data;
}

export async function createKnowledgeDocument(
  payload: KnowledgeDocumentCreate,
): Promise<KnowledgeDocumentSummary> {
  const response = await apiClient.post<KnowledgeDocumentSummary>(
    "/api/admin/knowledge/documents",
    payload,
  );
  return response.data;
}

export async function uploadKnowledgeDocumentFile(
  file: File,
  workspaceId: string,
): Promise<KnowledgeDocumentSummary> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("workspace_id", workspaceId);
  const response = await apiClient.post<KnowledgeDocumentSummary>(
    "/api/admin/knowledge/documents/upload",
    formData,
    {
      headers: { "Content-Type": "multipart/form-data" },
    },
  );
  return response.data;
}

export async function deleteKnowledgeDocument(id: string): Promise<void> {
  await apiClient.delete(`/api/admin/knowledge/documents/${id}`);
}

export async function reembedKnowledgeDocument(
  id: string,
): Promise<KnowledgeDocumentSummary> {
  const { data } = await apiClient.post<KnowledgeDocumentSummary>(
    `/api/admin/knowledge/documents/${id}/reembed`,
  );
  return data;
}

export async function queryKnowledgeBase(
  payload: KnowledgeQuery,
): Promise<KnowledgeQueryFullResponse> {
  const response = await apiClient.post<KnowledgeQueryFullResponse>(
    "/api/admin/knowledge/query",
    payload,
  );
  return response.data;
}

export async function renameKnowledgeDocument(id: string, title: string) {
  return (await apiClient.patch<KnowledgeDocumentSummary>(
    `/api/admin/knowledge/documents/${id}`, { title },
  )).data;
}

export async function readKnowledgeChunk(id: string, position: number) {
  return (await apiClient.get<{ text: string }>(
    `/api/admin/knowledge/documents/${id}/chunks/${position}`,
  )).data.text;
}
