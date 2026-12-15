import type { Band2Q, Cell, Week2Q } from '../../../src/plan/fm/tables';

// Miles of a cell (short E minutes count 0; the book rounds them into the total), or null when it cannot be computed (I/R by minutes, L, E of 10 min or more).
export const cellMi = (c: Cell): number | null => {
  let s = 0;
  for (const p of c.pieces) {
    if ('rest' in p) continue;
    if ('x' in p) {
      if ('min' in p.rep) return null;
      if ('km' in p.rep) return null;
      s += p.x * ('mi' in p.rep ? p.rep.mi : p.rep.m / 1609);
    } else if ('tMin' in p || 'totalMin' in p || p.z === 'L') return null;
    else if ('min' in p) {
      if (p.min >= 10) return null;
    } else if ('km' in p) return null;
    else s += p.mi;
  }
  return s;
};


/** Cells whose printed total (miles) disagrees with their pieces; cells without a printed total are skipped. */
export const printedTotalMismatches = (bands: readonly Band2Q[]): string[] => {
  const out: string[] = [];
  for (const [bi, b] of bands.entries())
    for (const [w, wk] of Object.entries(b.weeks)) {
      if ('noQ' in wk) continue;
      for (const q of ['q1', 'q2'] as const) {
        const c = (wk as Week2Q)[q];
        const mi = cellMi(c);
        if (mi === null || c.mi === undefined) continue;
        const hasMetres = c.pieces.some((p) => 'x' in p && 'm' in p.rep);
        // Printed totals include jog recoveries, so metre reps may print more than their own distance.
        const low = hasMetres ? -9 : -0.6;
        const d = c.mi - mi;
        const eMin = c.pieces.reduce((n, p) => n + ('min' in p && p.z === 'E' ? p.min : 0), 0);
        if (d < low || d > 0.6 + eMin / 8 + (hasMetres ? 9 : 0)) out.push(`band ${bi + 1} wk ${w} ${q}: sum ${mi.toFixed(2)} printed ${c.mi}`);
      }
    }
  return out;
};
