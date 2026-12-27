import { build } from 'esbuild'

// ESM without Node built-ins: the hosted server runs this on Cloudflare Workers.
await build({
  entryPoints: ['src/index.ts'],
  bundle: true,
  packages: 'external',
  platform: 'neutral',
  target: 'es2022',
  format: 'esm',
  outfile: 'dist/index.js',
  legalComments: 'none',
})
console.log('built dist/index.js')
