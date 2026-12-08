import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, loadEnv } from 'vite'
import { fileURLToPath } from 'node:url'

// ports come from back/.env
const { BACKEND_PORT, FRONTEND_PORT } = loadEnv('', fileURLToPath(new URL('../back', import.meta.url)), ['BACKEND_PORT', 'FRONTEND_PORT'])

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // a localhost VITE_API_URL gets BACKEND_PORT as its port
  const api = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL
  if (BACKEND_PORT && api && URL.canParse(api)) {
    const url = new URL(api)
    if (['localhost', '127.0.0.1'].includes(url.hostname)) {
      url.port = BACKEND_PORT
      process.env.VITE_API_URL = url.href
    }
  }
  return {
    server: {
      port: Number(FRONTEND_PORT) || undefined,
      strictPort: true,
      open: true,
    },
    plugins: [
      react(),
      babel({ presets: [reactCompilerPreset()] })
    ],
  }
})
