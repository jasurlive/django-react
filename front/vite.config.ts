import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath } from 'node:url'

// ports and the app name come from back/.env (the same APP_NAME Django uses)
const { BACKEND_PORT, FRONTEND_PORT, APP_NAME: ENV_APP_NAME } = loadEnv('', fileURLToPath(new URL('../back', import.meta.url)), ['BACKEND_PORT', 'FRONTEND_PORT', 'APP_NAME'])
const APP_NAME = ENV_APP_NAME?.trim() || 'django-react'
const escapeHtml = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

// https://vite.dev/config/
export default defineConfig(() => {
  // dev: /api and /admin go to Django, so the browser sees one origin (same as production behind a reverse proxy)
  const backend = `http://127.0.0.1:${BACKEND_PORT}`

  return {
    server: {
      port: Number(FRONTEND_PORT) || undefined,
      strictPort: true,
      open: true,
      proxy: {
        '/api': backend,
        '/admin': backend,
        '/static': backend,
      },
    },
    define: {
      __APP_NAME__: JSON.stringify(APP_NAME),
    },
    build: {
      sourcemap: false,
      chunkSizeWarningLimit: 800,
    },
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] }),
      { name: 'app-name-title', transformIndexHtml: (html: string) => html.replace(/<title>.*?<\/title>/, `<title>${escapeHtml(APP_NAME)}</title>`) },
    ],
  }
})
