import type { ZonePaces } from '@paceplan/core';

import { toIsoDate } from '../../mobile/src/i18n/isoDate';
import { demo, DEMO_WEEKS, type Demo, type DemoDay, type DemoInput, type DemoWeek } from './demo.logic';
import i18n from './i18n';
import { startPhone } from './phone';

const t = i18n.t;
const $ = <T extends Element = HTMLElement>(selector: string) => document.querySelector<T>(selector) as T;
const ZONES = ['E', 'M', 'T', 'I', 'R'] as const;
/** The app's App Store page: every store button links to it once filled in. */
const APP_STORE_URL = '';
const STORE_BUTTON = '<a class="store" data-store><small>Tải miễn phí trên</small>App Store</a>';

const form = $<HTMLFormElement>('#demo');
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement;
const weeksField = field('weeks') as HTMLSelectElement;
for (let w = DEMO_WEEKS.min; w <= DEMO_WEEKS.max; w++) weeksField.add(new Option(String(w), String(w), w === DEMO_WEEKS.start, w === DEMO_WEEKS.start));

let shown: Extract<Demo, { ok: true }> | null = null;
let week = 0;
let day = 0;

const readInput = (): DemoInput => ({
  race: field('race').value as DemoInput['race'],
  time: field('time').value,
  km: Number(field('km').value.trim() || Number.NaN),
  runs: Number(field('runs').value),
  goal: field('goal').value as DemoInput['goal'],
  weeks: Number(field('weeks').value),
});

/** Digits become a time from the right, as in the app: 4754 → 47:54, 14500 → 1:45:00. */
const asTime = (text: string) => text.replace(/\D/g, '').slice(0, 5).replace(/^0+(?=\d{3})/, '').replace(/(\d{1,2})(?=(\d{2})+$)/g, '$1:');

/** A slot is as wide as its value: its ::after holds the same text. */
const fitSlots = () => {
  for (const el of form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('.slot > *')) {
    (el.parentElement as HTMLElement).dataset.text = el instanceof HTMLSelectElement ? (el.selectedOptions[0]?.text ?? '') : el.value || '0';
  }
};

const paceOf = (paces: ZonePaces, zone: (typeof ZONES)[number]) => (zone === 'E' ? `${clock(paces.E.fast)}–${clock(paces.E.slow)}` : clock(paces[zone]));
const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;

function drawPlan(d: Extract<Demo, { ok: true }>) {
  const goal = d.planName ? `Marathon theo kiểu “${d.planName}”` : 'Half marathon';
  $('#summary').innerHTML = `<strong>${d.weeks.length} tuần, ${d.sessions} buổi, ${d.totalKm.toLocaleString('vi-VN')} km</strong> đến ngày đua ${d.raceDate}. ${goal}, tuần cao nhất ${d.peakKm} km. Sức chạy hiện tại: VDOT ${String(d.vdot).replace('.', ',')}. Tập đủ giáo án, bạn có thể nhắm về đích sau ${d.predicted}.${d.caution ? ` ${d.caution}` : ''}`;
  $('#paces').innerHTML = ZONES.map(
    (z) => `<div><dt><b class="tag z-${z}"><i>${z}</i></b>${t(`zones.${z}.name`)}</dt><dd>${paceOf(d.paces, z)}<small>/km</small></dd></div>`,
  ).join('');
  const peak = Math.max(...d.weeks.map((w) => w.km));
  const range = $('#range');
  range.style.setProperty('--peak', String(peak));
  for (const old of range.querySelectorAll('label')) old.remove();
  range.insertAdjacentHTML('beforeend', d.weeks.map((w, i) => weekColumn(w, i, d.weeks.length)).join(''));
}

const ran = (w: DemoWeek) => w.days.filter((x): x is Extract<DemoDay, { card: unknown }> => x.km !== null);

/** The web shows the first week and the race week; the app shows the rest. */
const isLocked = (i: number, count: number) => i > 0 && i < count - 1;

const weekColumn = (w: DemoWeek, i: number, count: number) => `<label style="--i:${i}"${isLocked(i, count) ? ' class="locked"' : ''}>
<input type="radio" name="week" value="${i}" ${i === week ? 'checked' : ''} aria-label="Tuần ${w.index}, ${w.range.replace('–', 'đến')}, ${w.km} km${isLocked(i, count) ? ', xem trong app' : ''}">
<span class="col">${ran(w).map((s) => `<span class="run z-${s.zone}" style="--km:${s.kmValue.toFixed(1)}"></span>`).reverse().join('')}</span>
<span class="num">${i === count - 1 ? 'Đua' : w.index}</span></label>`;

function drawWeek(w: DemoWeek) {
  const count = shown?.weeks.length ?? 0;
  const locked = isLocked(week, count);
  const chosen = w.days[day] ?? w.days[0];
  const rows = w.days.map((x, i) => `<label class="day"><input type="radio" name="day" value="${i}" ${i === day && !locked ? 'checked' : ''}>
<span class="date"><small>${['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'][x.weekday]}</small>${x.day}</span>${x.km === null ? '<b class="tag none"></b>' : badge(x.zone)}<span class="what${x.km === null ? ' rest' : ''}">${x.title}</span><span class="far">${x.km ?? ''}</span></label>`);
  const head = `<h2>Tuần ${w.index} <small>${w.range}</small></h2><p>${w.km} km${w.tag ? `, ${w.tag.toLowerCase()}` : ''}</p>`;
  $('#week').innerHTML = locked
    ? `<div class="days">${head}<div class="blur" aria-hidden="true" inert>${rows.join('')}</div></div>
<div class="card lock"><h3>Tuần này có ${ran(w).length} buổi chạy</h3><p class="card-sub">Trên web bạn xem được tuần đầu và tuần đua. Trong app, bạn xem được từng buổi của cả ${count} tuần, với pace và lời khuyên cho mỗi bài.</p>${STORE_BUTTON}</div>`
    : `<div class="days">${head}<fieldset><legend class="sr">Chọn một ngày</legend>${rows.join('')}</fieldset></div>
<div class="card" aria-live="polite">${chosen ? sessionHtml(chosen) : ''}</div>`;
  if (locked) linkStore();
}

const badge = (zone: string) => (zone === 'race' ? '<b class="tag z-race"><i>&#9873;&#xFE0E;</i></b>' : `<b class="tag z-${zone}"><i>${zone}</i></b>`);

function sessionHtml(d: DemoDay): string {
  if (d.km === null) return `<h3>Nghỉ</h3><p class="card-sub">Hôm nay không có bài chạy.</p>`;
  const { card } = d;
  const lines = card.parts.map(
    (part) => `${part.title ? `<h4>${part.title}</h4>` : ''}<ul>${part.lines
      .map((l) => `${l.times ? `<li class="times">${t('session.repeat', { times: l.times })}</li>` : ''}<li>${l.zone === 'W' ? '<b class="tag none"></b>' : badge(l.zone)}<span class="what">${l.zone === 'W' ? t('session.walk', { text: l.text }) : l.text}${[l.name, l.rest].filter(Boolean).map((x) => `<small>${x}</small>`).join('')}</span><span class="far">${l.pace ?? ''}</span></li>`)
      .join('')}</ul>`,
  );
  return `<p class="card-date">${card.date}</p><h3>${card.title}</h3><p class="card-km">${card.km}</p>${card.time ? `<p class="card-sub">${card.time}</p>` : ''}${lines.join('')}`;
}

function linkStore() {
  if (!APP_STORE_URL) return;
  for (const a of document.querySelectorAll<HTMLAnchorElement>('[data-store]')) a.href = APP_STORE_URL;
}
function pickDay() {
  const days = shown?.weeks[week]?.days ?? [];
  const best = days.findIndex((d) => d.km !== null && d.zone !== 'E');
  day = Math.max(0, best >= 0 ? best : days.findIndex((d) => d.km !== null));
}

function update(showError: boolean) {
  fitSlots();
  const now = new Date();
  const next = demo(readInput(), now, toIsoDate(now), t);
  const error = $('#demo-error');
  for (const name of ['time', 'km']) field(name).setAttribute('aria-invalid', String(!next.ok && showError && next.field === name));
  $('.plan').classList.toggle('stale', !next.ok);
  if (!next.ok) {
    if (showError) error.textContent = next.message;
    return;
  }
  error.textContent = '';
  if (JSON.stringify(next) === JSON.stringify(shown)) return;
  shown = next;
  week = 0;
  pickDay();
  drawPlan(next);
  drawWeek(next.weeks[week]);
}

form.addEventListener('submit', (e) => e.preventDefault());
form.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement;
  if (el.name === 'time') el.value = asTime(el.value);
  if (el.name === 'km') el.value = el.value.replace(/\D/g, '');
  update(el instanceof HTMLSelectElement);
});
form.addEventListener('change', () => update(true));
// The focused slot is drawn like a selection, so make it one: typing replaces the number (iOS puts the caret where tapped).
form.addEventListener('focusin', (e) => {
  const el = e.target;
  if (el instanceof HTMLInputElement) setTimeout(() => el.setSelectionRange(0, el.value.length));
});
$('#range').addEventListener('change', (e) => {
  week = Number((e.target as HTMLInputElement).value);
  pickDay();
  if (shown) drawWeek(shown.weeks[week]);
});
$('#week').addEventListener('change', (e) => {
  day = Number((e.target as HTMLInputElement).value);
  if (!shown) return;
  drawWeek(shown.weeks[week]);
  $<HTMLInputElement>(`#week input[value="${day}"]`).focus({ preventScroll: true }); // the redraw took it away
});

update(true);
linkStore();
startPhone($('#phone'), $('#stops'));
