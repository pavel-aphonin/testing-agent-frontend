import { apiClient } from "@/api/client";
import type { CurrentUser, LoginResponse } from "@/types";

export async function login(
  email: string,
  password: string,
  signal?: AbortSignal,
): Promise<LoginResponse> {
  // fastapi-users uses x-www-form-urlencoded for the JWT login endpoint
  // (OAuth2PasswordRequestForm under the hood). The "username" field is
  // the email address.
  const params = new URLSearchParams();
  params.append("username", email);
  params.append("password", password);

  const response = await apiClient.post<LoginResponse>(
    "/auth/jwt/login",
    params,
    {
      signal,
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    },
  );
  return response.data;
}

export async function fetchMe(signal?: AbortSignal): Promise<CurrentUser> {
  const response = await apiClient.get<CurrentUser>("/users/me", { signal });
  return response.data;
}

// PER-142: silent refresh of the access token. Backend endpoint
// (defined in app/auth/users.py refresh_router) accepts a still-valid
// JWT and mints a fresh one with the full configured lifetime. The
// frontend interceptor calls this proactively shortly before expiry —
// see client.ts maybeRefresh().
export interface RefreshResponse {
  access_token: string;
  token_type: string;
}

export async function refreshAccessToken(): Promise<RefreshResponse> {
  const response = await apiClient.post<RefreshResponse>(
    "/auth/jwt/refresh",
  );
  return response.data;
}

// Decode the ``exp`` claim from a JWT without verifying the signature.
// We're decoding only to schedule the refresh; the backend always
// re-verifies on the next call, so signature trust isn't required
// here. Returns the Unix timestamp (seconds) or null if the token
// shape is unexpected.
export function decodeJwtExp(token: string): number | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    // base64url → base64 + padding
    const b64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const json = atob(padded);
    const data = JSON.parse(json) as { exp?: unknown };
    return typeof data.exp === "number" ? data.exp : null;
  } catch {
    return null;
  }
}
