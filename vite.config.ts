import { readFileSync } from 'node:fs';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const base = process.env.BASE_PATH ?? '';
if (base && (!base.startsWith('/') || base.startsWith('//') || base.endsWith('/'))) {
  throw new Error('BASE_PATH must be empty or a path like /ruokolo');
}

export default defineConfig({
  build: { license: { fileName: 'THIRD-PARTY-LICENSES.md' } },
  plugins: [
    sveltekit({ adapter: adapter(), paths: { base: base as '' | `/${string}` }, serviceWorker: { register: false } }),
    {
      name: 'ruokolo-project-license',
      apply: 'build',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'LICENSE', source: readFileSync(new URL('./LICENSE', import.meta.url)) });
      }
    }
  ]
});
