import type { ZonePaces } from '../../paces';
import { FM_2Q, HM_SESSIONS, LONG_RUN, QUALITY_LIMITS, SESSION_TEMPLATES as TPL } from '../../rules';
import { KM_EPS, floorTo, kmForMinutes, zoneLimitKm } from '../limits';
import type { Step } from '../types';
import type { Cell, Piece, Rec, Rep } from './tables';

/** `byTime`: a time-based plan (Table 14.8): the book's minutes stand, zone caps do not cut them (D19). */
export type FmCtx = { weekKm: number; paces: ZonePaces; longCapKm: number; byTime?: boolean };
/** `easy`: the day becomes an E + strides run sized by the week's E fill. */
export type FmSession = { kind: 'long' | 'quality'; steps: Step[]; optional?: true } | { kind: 'easy' };

type Fast = 'M' | 'T' | 'I' | 'R';
const FAST: Fast[] = ['M', 'T', 'I', 'R'];
const mToKm = (m: number) => m / 1000;
const totalKm = (steps: Step[], zone: Fast) =>
  steps.filter((s) => s.zone === zone).reduce((a, s) => a + mToKm((s.distanceM ?? 0) * (s.repeat ?? 1)), 0);
/** Book miles to metres, rounded to 100 m (D1). */
const miM = (mi: number) => Math.round(mi * FM_2Q.mileKm * 10) * 100;

/** Book km to metres, rounded to 100 m. */
const kmM = (km: number) => Math.round(km * 10) * 100;

/** Rest after a T rep of `repKm`: 1 min per 5 min of rep, whole minutes (DANIELS p354). */
const tRestS = (repKm: number, tPace: number) => Math.floor((repKm * tPace) / 60 / QUALITY_LIMITS.T.repMinutesPerRestMinute) * 60;

const recOf = (rec?: Rec): Partial<Step> =>
  !rec ? {} : 'restMin' in rec ? { recoveryS: rec.restMin * 60, recovery: 'rest' } : 'jogMin' in rec ? { recoveryS: rec.jogMin * 60, recovery: 'jog' } : { recoveryM: rec.jogM };
/** `min` minutes at the zone's pace, distance rounded down to the metre. */
const timed = (z: Fast, min: number, paces: ZonePaces): Step => ({ zone: z, durationS: min * 60, distanceM: Math.floor(((min * 60) / paces[z]) * 1000) });
const repStep = (rep: Rep, x: number, paces: ZonePaces): Step =>
  'min' in rep
    ? { ...timed(rep.z, rep.min, paces), repeat: x }
    : { zone: rep.z, distanceM: 'mi' in rep ? miM(rep.mi) : 'km' in rep ? kmM(rep.km) : rep.m, repeat: x };

const toSteps = (pieces: Piece[], paces: ZonePaces): Step[] => {
  const steps: Step[] = [];
  for (const p of pieces) {
    if ('rest' in p) {
      const prev = steps[steps.length - 1];
      if (!prev) continue;
      // A standing rest follows the last rep only; the reps before it keep their own recovery.
      if (prev.recoveryS === p.rest * 60 && prev.recovery === 'rest') continue; // the reps already rest that long
      if ((prev.repeat ?? 1) > 1) {
        const { repeat, ...last } = prev;
        steps.splice(steps.length - 1, 1, { ...prev, repeat: (repeat ?? 1) - 1 }, { ...last, recoveryS: p.rest * 60, recovery: 'rest' });
      } else Object.assign(prev, { recoveryS: p.rest * 60, recovery: 'rest' });
    } else if ('x' in p) {
      const step = { ...repStep(p.rep, p.x, paces), ...recOf(p.rec) };
      // T reps with no printed rest: 1 min per 5 min of rep (DANIELS p354, as the continuous-T split).
      if (!p.rec && step.zone === 'T') Object.assign(step, { recoveryS: tRestS(mToKm(step.distanceM ?? 0), paces.T), recovery: 'rest' });
      steps.push(step);
    }
    else if ('tMin' in p) {
      // "T 20-20-10-10": a run of equal blocks becomes one rep group; every block is followed by the rest.
      p.tMin.forEach((min, i) => {
        const prev = steps[steps.length - 1];
        if (i > 0 && prev?.durationS === min * 60) prev.repeat = (prev.repeat ?? 1) + 1;
        else steps.push({ ...timed('T', min, paces), recoveryS: p.restMin * 60, recovery: 'rest' });
      });
    }
    // Printed minutes are maxima (D2): whole reps that fit, e.g. I 15 of 2-min reps -> 7.
    else if ('totalMin' in p) steps.push({ ...timed(p.z, p.repMin, paces), repeat: Math.floor(p.totalMin / p.repMin), recoveryS: p.jogMin * 60, recovery: 'jog' });
    else if ('min' in p && p.z === 'M') steps.push(timed('M', p.min, paces));
    else if (p.z === 'L') continue; // a long cell never reaches here: fmSession makes it a long run
    else if ('min' in p) steps.push({ zone: p.z, durationS: p.min * 60, distanceM: kmForMinutes(p.min, paces.E.slow) * 1000 });
    else steps.push({ zone: p.z, distanceM: 'km' in p ? kmM(p.km) : miM(p.mi) });
  }
  return steps;
};

/** Cut `zone` to `cap` km from the end of the cell: drop reps of the last group, else shorten the last block in `continuousRoundKm` steps (D2). */
const cut = (steps: Step[], zone: Fast, cap: number): Step[] => {
  const out = [...steps];
  let total = totalKm(out, zone);
  for (let i = out.length - 1; i >= 0 && total > cap + KM_EPS; i--) {
    const s = out[i];
    if (!s || s.zone !== zone) continue;
    const km = mToKm((s.distanceM ?? 0) * (s.repeat ?? 1));
    const allowed = cap - (total - km);
    let next: Step | null = null;
    if (s.repeat !== undefined) {
      const n = Math.floor((allowed * 1000) / (s.distanceM ?? 1) + 1e-9);
      if (n >= 1) next = { ...s, repeat: n };
    } else if (floorTo(allowed, TPL.T.continuousRoundKm) > 0) {
      next = { zone: s.zone, distanceM: floorTo(allowed, TPL.T.continuousRoundKm) * 1000, ...(s.recoveryS ? { recoveryS: s.recoveryS, recovery: s.recovery } : {}) };
    }
    total += (next ? mToKm((next.distanceM ?? 0) * (next.repeat ?? 1)) : 0) - km;
    if (next) out[i] = next;
    else out.splice(i, 1);
  }
  return out;
};

/** A continuous T (also a rep group cut to one rep) over the limit becomes equal reps with 1 min rest per 5 min of rep (D13). */
const splitT = (s: Step, tPace: number): Step => {
  const timeS = (mToKm(s.distanceM ?? 0) * tPace);
  const limitS = QUALITY_LIMITS.T.maxContinuousMinutes * 60;
  if (s.zone !== 'T' || (s.repeat ?? 1) > 1 || timeS <= limitS) return s;
  const count = Math.ceil(timeS / limitS - 1e-9);
  const repM = floorTo((s.distanceM ?? 0) / count, 100);
  return { zone: 'T', distanceM: repM, repeat: count, recoveryS: tRestS(mToKm(repM), tPace), recovery: 'rest' };
};

/** One FM session from a book cell: the cell's shape, cut to this week's zone caps (spec 7.3; Plan 2e-a). */
export const fmSession = (cell: Cell, { weekKm, paces, longCapKm, byTime }: FmCtx): FmSession => {
  const flag = cell.optional ? { optional: true as const } : {};
  const long = cell.pieces.find((p) => 'z' in p && p.z === 'L');
  if (long && 'z' in long && long.z === 'L') {
    // "L 150" (time table) is a long run of at most 150 min, like `maxMin`.
    const maxMin = 'min' in long ? long.min : 'maxMin' in long ? long.maxMin : undefined;
    const km = floorTo(Math.min(('km' in long && long.km) || Infinity, maxMin ? kmForMinutes(maxMin, paces.E.slow) : Infinity, longCapKm), LONG_RUN.roundKm);
    return km > 0 ? { kind: 'long', steps: [{ zone: 'E', distanceM: km * 1000 }], ...flag } : { kind: 'easy' };
  }
  let steps = toSteps(cell.pieces, paces);
  const parts = (['T', 'I', 'R'] as const).filter((z) => steps.some((s) => s.zone === z)).length;
  for (const zone of byTime ? [] : FAST) {
    if (!steps.some((s) => s.zone === zone)) continue;
    const cap = zoneLimitKm(zone, weekKm, paces[zone]) / (zone === 'M' ? 1 : parts);
    const floor = zone === 'M' ? 0 : parts > 1 ? HM_SESSIONS.combo.floorKm[zone] : QUALITY_LIMITS.floorKm[zone];
    const before = totalKm(steps, zone);
    if (cap < floor - KM_EPS) steps = steps.filter((s) => s.zone !== zone);
    else if (before > cap + KM_EPS) {
      steps = cut(steps, zone, cap);
      if (totalKm(steps, zone) < floor - KM_EPS) steps = steps.filter((s) => s.zone !== zone);
    }
  }
  if (!steps.some((s) => FAST.includes(s.zone as Fast))) return { kind: 'easy' };
  return { kind: 'quality', steps: steps.map((s) => splitT(s, paces.T)), ...flag };
};
