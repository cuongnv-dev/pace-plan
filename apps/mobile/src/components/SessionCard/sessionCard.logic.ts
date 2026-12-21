import {
  formatKm, formatMinSec, formatOneDecimal, formatPace, restsAfterLastRep, sessionKm, sessionMinutes, WARM_UP_BELOW_KM, zoneKm, type Session, type Step, type StepZone, type ZonePaces,
} from '@paceplan/core';
import type { TFunction } from 'i18next';

import { formatDate } from '@/i18n/formatDate';
import { formatMinutes } from '@/i18n/formatMinutes';

import type { Zone } from '../ZoneBadge/ZoneBadge';
import type { SessionCardProps } from './SessionCard';

/** `name` says what the zone letter stands for, `rest` what to do between the reps. `times` and `blockLines` are set on the first line of a repeated block: how often it repeats and how many lines it holds. */
export type SessionLine = { zone: StepZone; name: string | null; text: string; rest: string | null; pace: string | null; times?: number; blockLines?: number };
/** A part of a session; `title` null when the session is all one part. */
export type SessionPart = { title: string | null; lines: SessionLine[] };
type MainZone = Exclude<Zone, 'E'>;

const STEP_KEYS = ['zone', 'distanceM', 'durationS', 'repeat', 'recoveryM', 'recoveryS', 'recovery'] as const satisfies readonly (keyof Step)[];
const sameStep = (a: Step, b: Step | undefined) => STEP_KEYS.every((k) => a[k] === b?.[k]);

const isFast = ({ zone }: { zone: StepZone }) => zone !== 'E' && zone !== 'W';

/**
 * Steps with their repeated blocks folded: at each position the shortest block of 2 steps or more that repeats right
 * after itself, with all its repeats; otherwise the step alone (`times` 1). An easy first or last step never joins a
 * block with a fast step: it is the warm-up or the cool-down, with its own title.
 */
export function groupSteps(steps: Step[]): { times: number; steps: Step[] }[] {
  const groups: { times: number; steps: Step[] }[] = [];
  let at = 0;
  while (at < steps.length) {
    let group = { times: 1, steps: steps.slice(at, at + 1) };
    for (let size = 2; at + 2 * size <= steps.length; size++) {
      const block = steps.slice(at, at + size);
      const fast = block.some(isFast);
      if (fast && at === 0 && !isFast(steps[0])) break;
      const end = steps.length - (fast && !isFast(steps[steps.length - 1]) ? 1 : 0);
      let times = 1;
      while (at + (times + 1) * size <= end && block.every((step, i) => sameStep(step, steps[at + times * size + i]))) times++;
      if (times > 1) {
        group = { times, steps: block };
        break;
      }
    }
    groups.push(group);
    at += group.times * group.steps.length;
  }
  return groups;
}

const durationText = (s: number, t: TFunction) =>
  [...(s >= 60 ? [t('time.minutes', { m: Math.floor(s / 60) })] : []), ...(s % 60 ? [t('session.seconds', { s: s % 60 })] : [])].join(' '); // never "3:30", which reads as a pace

const distanceText = (m: number, t: TFunction) => (m < 1000 ? t('session.metres', { m }) : t('session.km', { km: formatKm(m) }));

function stepText({ zone, distanceM = 0, durationS, repeat }: Step, t: TFunction): string {
  if (zone === 'race') return t('session.km', { km: formatOneDecimal(distanceM / 1000) });
  const size = durationS ? durationText(durationS, t) : distanceText(distanceM, t);
  return repeat && repeat > 1 ? t('session.reps', { times: repeat, text: size }) : size;
}

/** "Nghỉ hoàn toàn 1 phút giữa các lần", or "sau mỗi lần" when `afterLast`; null when there is nothing to rest for. */
function restText({ repeat = 1, recoveryM, recoveryS, recovery }: Step, afterLast: boolean, t: TFunction): string | null {
  if ((!recoveryM && !recoveryS) || (repeat === 1 && !afterLast)) return null;
  const rest = recoveryS // first: a timed jog or walk also holds its estimated metres
    ? t(`session.recovery.${recovery ?? 'unknown'}`, { rest: durationText(recoveryS, t) })
    : t('session.recovery.jog', { rest: distanceText(recoveryM ?? 0, t) });
  return repeat > 1 ? t(afterLast ? 'session.afterEachRep' : 'session.betweenReps', { rest }) : rest;
}

const paceText = (zone: StepZone, paces: ZonePaces): string | null =>
  zone === 'W' || zone === 'race' ? null : zone === 'E' ? `${formatMinSec(paces.E.fast)}–${formatPace(paces.E.slow)}` : formatPace(paces[zone]);

/** Short fast runs without a distance are strides, not R reps. */
export const isStrides = ({ zone, distanceM }: Step): boolean => zone === 'R' && !distanceM;

/** A walk says it in its text and the race in its title. */
const zoneName = (step: Step, t: TFunction): string | null =>
  step.zone === 'W' || step.zone === 'race' ? null : isStrides(step) ? t('session.strides') : t(`zones.${step.zone}.name`);

/** One line per step, a repeated block written once. */
export const sessionLines = (session: Session, paces: ZonePaces, t: TFunction): SessionLine[] => {
  let at = 0; // where the group starts in session.steps
  return groupSteps(session.steps).flatMap(({ times, steps }) => {
    const start = at;
    at += times * steps.length;
    return steps.map((step, i) => ({
      zone: step.zone,
      name: zoneName(step, t),
      text: stepText(step, t),
      rest: restText(step, restsAfterLastRep(session.steps, start + i), t),
      pace: paceText(step.zone, paces),
      ...(times > 1 && i === 0 ? { times, blockLines: steps.length } : {}),
    }));
  });
};

/** The lines as the card draws them: each repeated block together, every other line alone. */
export function lineBlocks(lines: SessionLine[]): SessionLine[][] {
  const blocks: SessionLine[][] = [];
  let at = 0;
  while (at < lines.length) {
    const size = lines[at].blockLines ?? 1;
    blocks.push(lines.slice(at, at + size));
    at += size;
  }
  return blocks;
}

/** Km of easy running in these steps; a timed step counts at the middle of the E pace, not by the distance core estimates for it, a walk counts nothing. */
const easyKm = (groups: ReturnType<typeof groupSteps>, { E }: ZonePaces): number =>
  groups.reduce((sum, { times, steps }) => {
    const km = steps.map(({ zone, distanceM = 0, durationS, repeat = 1 }) =>
      zone === 'E' ? (durationS ? durationS / ((E.fast + E.slow) / 2) : distanceM / 1000) * repeat : 0);
    return sum + times * km.reduce((a, b) => a + b, 0);
  }, 0);

/** Easy running before and after the fast part, each under its own title: a warm-up / cool-down when short, else an easy run; one part when there is no fast zone or nothing around it. */
export function sessionParts(session: Session, lines: SessionLine[], paces: ZonePaces, t: TFunction): SessionPart[] {
  const blocks = lineBlocks(lines);
  const first = blocks.findIndex((b) => b.some(isFast));
  const last = blocks.findLastIndex((b) => b.some(isFast));
  if (!mainZones(session).length || (first === 0 && last === blocks.length - 1)) return [{ title: null, lines }];
  const groups = groupSteps(session.steps); // one per block
  const title = (part: typeof groups, short: 'before' | 'after') => t(`session.part.${easyKm(part, paces) < WARM_UP_BELOW_KM ? short : 'easy'}`);
  return [
    { title: title(groups.slice(0, first), 'before'), lines: blocks.slice(0, first).flat() },
    { title: t('session.part.main'), lines: blocks.slice(first, last + 1).flat() },
    { title: title(groups.slice(last + 1), 'after'), lines: blocks.slice(last + 1).flat() },
  ].filter((part) => part.lines.length);
}

/** "Khoảng 50–55 phút" or "Khoảng 55 phút – 1 giờ 5 phút", to the nearest 5 minutes; null for the race. */
export function sessionTimeText(session: Session, paces: ZonePaces, t: TFunction): string | null {
  const { min, max } = sessionMinutes(session, paces);
  if (!max) return null;
  const [from, to] = [min, max].map((m) => Math.max(5, Math.round(m / 5) * 5));
  if (from === to) return t('session.about', { time: formatMinutes(to) });
  const time = to < 60 ? t('time.minutes', { m: `${from}–${to}` }) : `${formatMinutes(from)} – ${formatMinutes(to)}`;
  return t('session.about', { time });
}

/** Fast zones of a quality or long session in step order, each once; strides (R without a distance) do not count. */
export function mainZones({ kind, steps }: Session): MainZone[] {
  if (kind !== 'quality' && kind !== 'long') return [];
  const fast = steps.filter((s) => !isStrides(s)).map((s) => s.zone);
  return [...new Set(fast.filter((z) => z !== 'E' && z !== 'W' && z !== 'race'))];
}

/** The zone of the session's badge in the week strip and the plan: the main zone with the most km (the first on a tie), else E; none for a race. */
export function barZone(session: Session): Zone | null {
  if (session.kind === 'race') return null;
  const zones = mainZones(session);
  return zones.reduce<Zone>((best, z) => (zoneKm(session, z) > zoneKm(session, best) ? z : best), zones[0] ?? 'E');
}

export function sessionTitle(session: Session, t: TFunction): string {
  const zones = mainZones(session);
  const joined = zones.map((z) => t(`zones.${z}.name`)).join(' + ');
  if (session.kind === 'long') return joined ? t('session.title.longWith', { zones: joined }) : t('session.title.long');
  if (session.kind !== 'quality') return t(`session.title.${session.kind}`);
  return zones.length > 1 ? joined : t(`session.title.${zones[0] ?? 'easy'}`);
}

/** The session's km, one decimal at most: "16,5 km". */
export const sessionKmText = (session: Session, t: TFunction): string =>
  t('session.km', { km: formatKm(Math.round(sessionKm(session) * 10) * 100) });

/** Everything a SessionCard shows for a session at these paces. */
export const sessionCard = (session: Session, paces: ZonePaces, t: TFunction): SessionCardProps => ({
  title: sessionTitle(session, t),
  date: formatDate(session.date),
  km: sessionKmText(session, t),
  time: sessionTimeText(session, paces, t),
  tags: [...(session.optional ? [t('session.optional')] : []), ...(session.raceSlot ? [t('session.raceSlot')] : [])],
  parts: session.kind === 'race' ? [] : sessionParts(session, sessionLines(session, paces, t), paces, t), // the race is its title and km
});

/** A walk has no zone badge, so its text says it. */
export const lineLabel = ({ zone, text }: SessionLine, t: TFunction): string => (zone === 'W' ? t('session.walk', { text }) : text);

/** The line as VoiceOver reads it: no "×", "4:47", "–" or "/km", which it reads badly. */
export function spokenLine(line: SessionLine, t: TFunction): string {
  const { zone, name, rest, pace } = line;
  const words = (text: string) =>
    text
      .replace('×', t('session.spokenTimes'))
      .replace(/(\d+):(\d\d)/g, (_, min: string, sec: string) => t('zones.spokenPace', { min, sec: Number(sec) }));
  const [from, to] = (pace ?? '').replace('/km', '').split('–').map(words);
  return [
    ...(name ? [zone, name] : []),
    words(lineLabel(line, t)),
    ...(rest ? [rest] : []),
    ...(pace ? [t('session.spokenPace', { pace: to ? t('zones.spokenRange', { from, to }) : from })] : []),
  ].join(', ');
}
