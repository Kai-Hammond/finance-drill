/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID?: string;
  readonly VITE_DRIVE_BANK_PATH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
