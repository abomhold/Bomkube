import { defineConfig } from 'vite'

// Relative base so the build works at https://<user>.github.io/<repo>/ and locally.
export default defineConfig({
  root: 'web',
  base: './',
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  server: { host: true },
  define: {
    __BUILD__: JSON.stringify(
      `${(process.env.GITHUB_SHA ?? 'dev').slice(0, 7)} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    ),
  },
})
