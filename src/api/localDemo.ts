import type { AppUploadResponse } from "@/types";

// Never use the authenticated API client for the loopback channel.
const bridge = "http://127.0.0.1:48937";
const prefix = "markov-local-view:";
export type LocalSelection = AppUploadResponse & { key: string; workspace: string; byok?: boolean; selection?: {connection:string;generation:string;service:string;model:string} | null };

export class LocalStreamClosed extends Error {}

async function request(path: string, key: string, signal: AbortSignal, method = "POST") {
  const response = await fetch(bridge + path, {
    method, signal, credentials: "omit", redirect: "error", cache: "no-store",
    referrerPolicy: "no-referrer",
    headers: {
      "X-Markov-Local": key,
      ...(path === "/choose" ? {
        "Accept-Language": document.documentElement.lang.startsWith("en") ? "en" : "ru",
      } : {}),
    },
  });
  if (response.status === 404 && path.startsWith("/frame/")) throw new LocalStreamClosed();
  if (!response.ok) throw new Error("Local agent unavailable");
  return response;
}

export async function chooseLocalBuild(): Promise<LocalSelection | null> {
  // The Mac runs these steps sequentially: file picker (90 s), APK
  // identification (15 s), optional consent (60 s), then Keychain (30 s).
  // Allow time for the bridge's heartbeat and policy lookup as well.
  const response = await request("/choose", "choose", AbortSignal.timeout(210_000));
  if (response.status === 204) return null;
  const data = await response.json();
  if (!data.upload_id?.startsWith("local:") || !data.key) throw new Error("Invalid selection");
  return data;
}

export async function wakeLocalAgent(id: string, key: string) {
  sessionStorage.setItem(prefix + "quiet", "1");
  sessionStorage.setItem(prefix + id, key);
  await request("/wake", key, AbortSignal.timeout(5000));
}

export const viewKey = (id: string) => sessionStorage.getItem(prefix + id);
export const forgetView = (id: string) => sessionStorage.removeItem(prefix + id);

export const quietDemo = () => sessionStorage.getItem(prefix + "quiet") === "1";
export const resumePolling = () => sessionStorage.removeItem(prefix + "quiet");

export function forgetAllViews() {
  for (const name of Object.keys(sessionStorage)) {
    if (name.startsWith(prefix)) sessionStorage.removeItem(name);
  }
}

export async function localFrame(id: string, signal: AbortSignal) {
  const key = viewKey(id);
  if (!key) throw new Error("Open the original tab");
  const res = await request("/frame/" + encodeURIComponent(id), key, signal, "GET");
  if (res.status !== 200 || res.headers.get("Content-Type") !== "image/jpeg") {
    throw new Error("Waiting for frame");
  }
  return { data: await res.blob() };
}
