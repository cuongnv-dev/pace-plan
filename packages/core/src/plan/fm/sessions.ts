import type { ZonePaces } from '../../paces';
import { FM_2Q, LONG_RUN, QUALITY_LIMITS, SESSION_TEMPLATES } from '../../rules';
import { floorTo, metresIn, timedRecovery } from '../limits';
import type { Step } from '../types';
import type { Cell, Piece, Rec, Rep } from './tables';

/** `weekKm` sizes the 5-week cycle's sessions, whose table prints none. */
export type FmCtx = { weekKm: number; paces: ZonePaces; longCapKm: number };
/** `easy`: the day becomes an E + strides run sized by the week's E fill. */
export type FmSession = { kind: 'long' | 'quality'; steps: Step[]; optional?: true } | { kind: 'easy' };

type Fast = 'M' | 'T' | 'I' | 'R';
const mToKm = (m: number) => m / 1000;
/** Book miles to metres, rounded to 100 m (D1). */
const miM = (mi: number) => Math.round(mi * FM_2Q.mileKm * 10) * 100;

/** Book km to metres, rounded to 100 m. */
const kmM = (km: number) => Math.round(km * 10) * 100;

/** Rest after a T rep of `repKm`: 1 min per 5 min of rep, whole minutes, at least 1 (DANIELS p354). */
const tRestS = (repKm: number, tPace: number) =>
  Math.max(SESSION_TEMPLATES.T.restS, Math.floor((repKm * tPace) / 60 / QUALITY_LIMITS.T.repMinutesPerRestMinute) * 60);

const recOf = (rec: Rec | undefined, paces: ZonePaces): Partial<Step> =>
  !rec ? {} : 'restMin' in rec ? { recoveryS: rec.restMin * 60, recovery: 'rest' } : 'jogMin' in rec ? timedRecovery('jog', rec.jogMin * 60, paces.E.slow) : { recoveryM: rec.jogM };
/** `min` minutes at the zone's pace, distance rounded down to the metre. */
const timed = (z: Fast, min: number, paces: ZonePaces): Step => ({ zone: z, durationS: min * 60, distanceM: metresIn(min * 60, paces[z]) });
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
      const step = { ...repStep(p.rep, p.x, paces), ...recOf(p.rec, paces) };
      // T reps with no printed rest: 1 min per 5 min of rep (DANIELS p354).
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
    else if ('totalMin' in p) steps.push({ ...timed(p.z, p.repMin, paces), repeat: Math.floor(p.totalMin / p.repMin), ...timedRecovery('jog', p.jogMin * 60, paces.E.slow) });
    else if ('min' in p && p.z === 'M') steps.push(timed('M', p.min, paces));
    else if (p.z === 'L') continue; // a long cell never reaches here: fmSession makes it a long run
    else if ('min' in p) steps.push({ zone: p.z, durationS: p.min * 60, distanceM: metresIn(p.min * 60, paces.E.slow) });
    else steps.push({ zone: p.z, distanceM: 'km' in p ? kmM(p.km) : miM(p.mi) });
  }
  return steps;
};

/** One FM session from a book cell, every piece at its printed size (owner 2026-12-20); only a long run has a cap (spec 7.3). */
export const fmSession = (cell: Cell, { paces, longCapKm }: Pick<FmCtx, 'paces' | 'longCapKm'>): FmSession => {
  const flag = cell.optional ? { optional: true as const } : {};
  const long = cell.pieces.find((p) => 'z' in p && p.z === 'L');
  if (long && 'z' in long && long.z === 'L') {
    // "L 150" (time table) is a long run of at most 150 min, like `maxMin`.
    const maxMin = 'min' in long ? long.min : 'maxMin' in long ? long.maxMin : undefined;
    const km = floorTo(Math.min(('km' in long && long.km) || Infinity, maxMin ? (maxMin * 60) / paces.E.slow : Infinity, longCapKm), LONG_RUN.roundKm);
    return km > 0 ? { kind: 'long', steps: [{ zone: 'E', distanceM: km * 1000 }], ...flag } : { kind: 'easy' };
  }
  return { kind: 'quality', steps: toSteps(cell.pieces, paces), ...flag };
};
