import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        // Overridable so the docker dev overlay can point at the api
        // container; localhost only resolves when everything runs on host.
        target: process.env.VITE_PROXY_TARGET ?? 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
  build: {
    commonjsOptions: {
      // The workspace-linked @forge/contracts package resolves through a
      // symlink to a real path outside node_modules, which the default
      // include pattern skips — without this its CommonJS dist exposes no
      // named exports to Rollup and every value import fails at build time.
      include: [/node_modules/, /backend\/libs\/contracts\/dist/],
    },
  },
})
