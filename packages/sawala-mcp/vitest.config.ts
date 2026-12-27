import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@sawala/mcp-tools': fileURLToPath(new URL('../mcp-tools/src/index.ts', import.meta.url)),
    },
  },
})
