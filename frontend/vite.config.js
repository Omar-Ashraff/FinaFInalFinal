import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    // Limit dev-time dependency scanning to the app entry. Without this, Vite
    // crawls every HTML file under root — including the 4.5 MB NetLogo Web
    // engine in public/netlogo/, whose minified scripts crash esbuild's parser.
    entries: ['index.html'],
  },
})
