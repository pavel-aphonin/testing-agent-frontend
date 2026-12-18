import { apiClient } from "@/api/client";
import type { AdminUser, AdminUserCreate } from "@/types";

export interface AdminUserUpdate {
  role_id?: string | null;
  is_active?: boolean | null;
  must_change_password?: boolean | null;
  password?: string | null;
}

export async function listAdminUsers(): Promise<AdminUser[]> {
  const response = await apiClient.get<AdminUser[]>("/api/admin/users");
  return response.data;
}

export async function createAdminUser(
  payload: AdminUserCreate,
): Promise<AdminUser> {
  const response = await apiClient.post<AdminUser>(
    "/api/admin/users",
    payload,
  );
  return response.data;
}

export async function updateAdminUser(
  userId: string,
  payload: AdminUserUpdate,
): Promise<AdminUser> {
  const response = await apiClient.patch<AdminUser>(
    `/api/admin/users/${userId}`,
    payload,
  );
  return response.data;
}

export async function deleteAdminUser(id: string): Promise<void> {
  await apiClient.delete(`/api/admin/users/${id}`);
}
