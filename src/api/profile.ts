import { apiClient, resolveApiBaseUrl } from "@/api/client";
import type { ChangePasswordRequest, CurrentUser } from "@/types";

export async function getMyProfile(): Promise<CurrentUser> {
  const response = await apiClient.get<CurrentUser>("/api/profile");
  return response.data;
}

export async function updateMyName(name: string): Promise<CurrentUser> {
  const response = await apiClient.patch<CurrentUser>("/users/me", { full_name: name.trim() || null });
  return response.data;
}

export async function changeMyPassword(
  payload: ChangePasswordRequest,
): Promise<void> {
  await apiClient.post("/api/profile/change-password", payload);
}

/** PER-136: self-service email change. Requires current password
 * (same drive-by guard as change-password). Returns the refreshed
 * profile so the caller can update its in-memory user. */
export async function changeMyEmail(payload: {
  current_password: string;
  new_email: string;
}): Promise<CurrentUser> {
  const r = await apiClient.post<CurrentUser>(
    "/api/profile/change-email",
    payload,
  );
  return r.data;
}

export async function uploadMyAvatar(file: File): Promise<CurrentUser> {
  const fd = new FormData();
  fd.append("file", file);
  const r = await apiClient.post("/api/profile/avatar", fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return r.data;
}

export async function deleteMyAvatar(): Promise<CurrentUser> {
  const r = await apiClient.delete("/api/profile/avatar");
  return r.data;
}

/** Resolve the stored ``avatar_path`` into a browser-fetchable URL. */
export function avatarAssetUrl(relPath: string | null | undefined): string | null {
  if (!relPath) return null;
  const base = resolveApiBaseUrl();
  const clean = relPath.replace(/^avatars\//, "");
  return `${base}/avatar-assets/${clean}`;
}
