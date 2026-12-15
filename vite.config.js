import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Offline shell (Day 4, Member 1): emits dist/sw.js with the exact list of built files, including the lazy-loaded
// pages, so the app opens with the network off after one online visit. See scripts/sw.template.js.
function offlineShell() {
  return {
    name: 'prepnest-offline-shell',
    enforce: 'post', // after Vite's own cleanup, so removed CSS-only chunks are not listed
    apply: 'build',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map')).map((f) => `/${f}`);
      const files = ['/', ...built, '/favicon.svg', '/demo/session.json'];
      const version = createHash('sha1').update(files.join('|')).digest('hex').slice(0, 10);
      const source = readFileSync(new URL('./scripts/sw.template.js', import.meta.url), 'utf8')
        .replace("const VERSION = '__VERSION__';", `const VERSION = '${version}';`)
        .replace('const FILES = __FILES__;', `const FILES = ${JSON.stringify(files)};`);
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineShell()],
  server: { port: 5173 },
});
