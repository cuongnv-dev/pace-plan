import { PAGES } from '../mobile/src/content/pages';
import vi from '../mobile/src/i18n/vi';

const esc = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const paragraphs = (body: string) => body.split('\n').map((p) => `<p>${esc(p)}</p>`).join('');
/** A missing contact fact shows as this text in pages.ts; a page with it must not be built. */
const complete = (html: string) => {
  if (html.includes('[chưa điền]')) throw new Error('pages.ts still has [chưa điền]');
  return html;
};

export function renderLegal(name: 'privacy' | 'terms' | 'health'): string {
  const { title, updated, sections } = PAGES[name];
  return complete(`
<div class="legal-head"><div class="wrap"><h1>${esc(title)}</h1>${updated ? `<p>${esc(vi.page.updated.replace('{{date}}', updated.split('-').reverse().join('/')))}</p>` : ''}</div></div>
<div class="wrap legal">
<nav class="toc" aria-label="Mục lục"><ul>${sections.map((s, i) => `<li><a href="#muc-${i + 1}">${esc(s.heading)}</a></li>`).join('')}</ul></nav>
<div class="legal-text">${sections.map((s, i) => `<section id="muc-${i + 1}"><h2>${esc(s.heading)}</h2>${paragraphs(s.body)}</section>`).join('\n')}</div>
</div>`);
}

export const renderFaq = (): string =>
  complete(PAGES.help.sections.map((s) => `<details><summary>${esc(s.heading)}</summary>${paragraphs(s.body)}</details>`).join('\n'));
