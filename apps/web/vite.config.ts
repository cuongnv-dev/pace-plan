import path from 'node:path';

import { defineConfig, type Plugin } from 'vitest/config';

import { renderFaq, renderLegal } from './pages';

const mobile = path.resolve(import.meta.dirname, '../mobile/src');

/** Fills `<!--legal:privacy-->` and `<!--faq-->` with the app's own page texts (src/content/pages.ts): one copy for both. */
const pages = (): Plugin => ({
  name: 'app-pages',
  transformIndexHtml: (html) =>
    html.replace(/<!--legal:(privacy|terms|health)-->/, (_, name: 'privacy' | 'terms' | 'health') => renderLegal(name)).replace('<!--faq-->', () => renderFaq()),
});

export default defineConfig({
  base: './', // works under any address
  plugins: [pages()],
  resolve: {
    alias: [
      { find: /^@\/i18n$/, replacement: path.resolve(import.meta.dirname, 'src/i18n.ts') },
      { find: /^@\//, replacement: `${mobile}/` },
    ],
  },
  build: { rollupOptions: { input: ['index.html', 'privacy/index.html', 'terms/index.html', 'health/index.html'].map((f) => path.resolve(import.meta.dirname, f)) } },
});
