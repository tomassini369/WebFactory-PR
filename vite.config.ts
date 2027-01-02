import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(), tailwindcss(),
    // The commercial experience has its own document and stylesheet graph.
    { name: 'commercial-landing-entry', configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        if (/^\/crear\/?(?:\?|$)/.test(req.url || '')) req.url = '/crear/index.html' + ((req.url || '').includes('?') ? '?' + (req.url || '').split('?').slice(1).join('?') : '')
        next()
      })
    } },
  ],
  resolve: { alias: { "@": new URL("./src", import.meta.url).pathname } },
  publicDir: 'assets',
  // The visual review route (/preview-review) is compiled only into non-production builds.
  // Netlify sets CONTEXT=production for production deploys; previews, branch deploys and local dev keep it.
  define: {
    __WF_PREVIEW_REVIEW__: JSON.stringify(process.env.CONTEXT !== 'production')
  },
  build: {
    target: 'es2022',
    rollupOptions: { input: { main: 'index.html', commercial: 'crear/index.html' } },
    // Do not publish original client sources in downloadable .map files.
    sourcemap: false
  }
})
