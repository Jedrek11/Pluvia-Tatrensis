import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';

export default defineConfig({
  plugins: [cloudflare()],
  worker: { format: 'es' },
  resolve: { alias: { '@openmeteo/file-format-wasm': fileURLToPath(new URL('./worker/om-wasm.js', import.meta.url)) } },
});
