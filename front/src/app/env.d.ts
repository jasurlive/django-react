interface ImportMetaEnv {
  // "/api" (same origin) or a full URL to another domain
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
