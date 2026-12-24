import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

const apiTarget = process.env.TYPEFORGE_API_PROXY_TARGET
  || `http://127.0.0.1:${process.env.PORT || 3001}`
let reportedUnavailableApi = false

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        configure(proxy) {
          proxy.on('error', (cause) => {
            if (reportedUnavailableApi) return
            reportedUnavailableApi = true
            console.error(`[vite] API at ${apiTarget} is unavailable (${cause.message}). Run npm run dev to start the API and web app together.`)
          })
        },
      },
    },
  },
})
