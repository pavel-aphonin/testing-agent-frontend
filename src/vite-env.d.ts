/// <reference types="vite/client" />

declare const __APP_VERSION__: string;
declare const __APP_BUILD__: string;

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare const __MAC_DOWNLOAD__: { sizeMB: string; version?: string };

declare const __LANDING_ART__: Record<string, string>;
