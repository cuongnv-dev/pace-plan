// Writes the public legal pages (index, privacy, terms, health) as static HTML into the directory given as the argument.
// The text is read from src/content/pages.ts: the app and the website never hold two copies.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

const SRC = path.resolve(import.meta.dirname, '../src');
const MISSING = '[chưa điền]'; // what pages.ts shows for a contact fact the owner has not filled in

/** Loads a .ts or .json file of src/ without a bundler. Only the relative imports of pages.ts, contact.ts and vi.ts need to resolve. */
function load(file) {
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  const require = (id) => load(path.resolve(path.dirname(file), id.endsWith('.json') ? id : `${id}.ts`));
  new Function('module', 'exports', 'require', outputText)(module, module.exports, require);
  return module.exports;
}

const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const STYLE = `<style>
:root{color-scheme:light dark}
body{font:16px/1.6 system-ui,sans-serif;max-width:40rem;margin:2rem auto;padding:0 1rem}
h1{font-size:1.6rem}h2{font-size:1.1rem;margin-top:1.6rem}p{white-space:pre-line}
</style>`;

const document = (title, body) => `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
${STYLE}
</head>
<body>
${body}
</body>
</html>
`;

const linkList = (links) =>
  `<ul>\n${links.map(({ href, title }) => `<li><a href="${href}">${esc(title)}</a></li>`).join('\n')}\n</ul>`;

export function renderPage(page, updatedLabel, back, links) {
  const sections = page.sections.map((s) => `<h2>${esc(s.heading)}</h2>\n<p>${esc(s.body)}</p>`);
  return document(
    page.title,
    [`<p><a href="${back}">PacePlan</a></p>`, `<h1>${esc(page.title)}</h1>`, updatedLabel && `<p>${esc(updatedLabel)}</p>`, ...sections, links && linkList(links)]
      .filter(Boolean)
      .join('\n'),
  );
}

export function renderHome({ name, summary, email, links }) {
  return document(
    name,
    `<h1>${esc(name)}</h1>\n<p>${esc(summary)}</p>\n<p><a href="mailto:${esc(email)}">${esc(email)}</a></p>\n${linkList(links)}`,
  );
}

/** Throws when an output lacks a heading of its page or still shows a missing contact fact. */
export function check(file, html, headings = []) {
  if (html.includes(MISSING)) throw new Error(`${file}: contains ${MISSING}`);
  for (const heading of headings) if (!html.includes(`<h2>${esc(heading)}</h2>`)) throw new Error(`${file}: heading "${heading}" is missing`);
}

function main(outDir) {
  const { PAGES } = load(path.join(SRC, 'content/pages.ts'));
  const { CONTACT } = load(path.join(SRC, 'content/contact.ts'));
  const { page: labels } = load(path.join(SRC, 'i18n/vi.ts')).default;
  const { expo } = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../app.json'), 'utf8'));

  const files = {
    'index.html': renderHome({
      name: expo.name,
      summary: PAGES.about.sections[0].body,
      email: CONTACT.email ?? MISSING,
      links: [
        { href: 'privacy/', title: PAGES.privacy.title },
        { href: 'terms/', title: PAGES.terms.title },
        { href: 'health/', title: PAGES.health.title },
      ],
    }),
  };
  for (const name of ['privacy', 'terms', 'health']) {
    const page = PAGES[name];
    const updated = page.updated && labels.updated.replace('{{date}}', page.updated.split('-').reverse().join('/'));
    const links = page.links?.map((link) => ({ href: `../${link}/`, title: PAGES[link].title }));
    files[`${name}/index.html`] = renderPage(page, updated, '../', links);
  }

  for (const [file, html] of Object.entries(files)) {
    const name = file.split('/')[0];
    check(file, html, PAGES[name]?.sections.map((s) => s.heading));
  }
  for (const [file, html] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(outDir, file)), { recursive: true });
    fs.writeFileSync(path.join(outDir, file), html);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const outDir = process.argv[2];
  if (!outDir) {
    console.error('Usage: npm run site --workspace apps/mobile -- <outDir>');
    process.exit(1);
  }
  main(path.resolve(outDir));
}
