import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [tailwindcss(), react()],
  build: {
    // Vite writes files under 4 KB into the stylesheet as `data:`, and the content
    // security policy refuses typefaces from there. Everything else keeps the default.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
  },
})
