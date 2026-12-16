import {
  formatKm, formatMinSec, formatOneDecimal, formatPace, sessionKm, zoneKm, type Session, type Step, type StepZone, type ZonePaces,
} from '@paceplan/core';
import type { TFunction } from 'i18next';

import { formatDate } from '@/i18n/formatDate';

import type { Zone } from '../ZoneBadge/ZoneBadge';
import type { SessionCardProps } from './SessionCard';

/** `name` says what the zone letter stands for. `times` and `blockLines` are set on the first line of a repeated block: how often it repeats and how many lines it holds. */
export type SessionLine = { zone: StepZone; name: string | null; text: string; pace: string | null; times?: number; blockLines?: number };
type MainZone = Exclude<Zone, 'E'>;

const STEP_KEYS = ['zone', 'distanceM', 'durationS', 'repeat', 'recoveryM', 'recoveryS', 'recovery'] as const satisfies readonly (keyof Step)[];
const sameStep = (a: Step, b: Step | undefined) => STEP_KEYS.every((k) => a[k] === b?.[k]);

/**
 * Steps with their repeated blocks folded: at each position the shortest block of 2 steps or more that repeats right
 * after itself, with all its repeats; otherwise the step alone (`times` 1).
 */
export function groupSteps(steps: Step[]): { times: number; steps: Step[] }[] {
  const groups: { times: number; steps: Step[] }[] = [];
  let at = 0;
  while (at < steps.length) {
    let group = { times: 1, steps: steps.slice(at, at + 1) };
    for (let size = 2; at + 2 * size <= steps.length; size++) {
      const block = steps.slice(at, at + size);
      let times = 1;
      while (block.every((step, i) => sameStep(step, steps[at + times * size + i]))) times++;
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

function stepText({ zone, distanceM = 0, durationS, repeat, recoveryM, recoveryS, recovery }: Step, t: TFunction): string {
  if (zone === 'race') return t('session.km', { km: formatOneDecimal(distanceM / 1000) });
  const size = durationS ? durationText(durationS, t) : distanceText(distanceM, t);
  const text = repeat && repeat > 1 ? t('session.reps', { times: repeat, text: size }) : size;
  if (recoveryM) return t('session.recovery.jog', { text, rest: distanceText(recoveryM, t) });
  if (!recoveryS) return text;
  return t(`session.recovery.${recovery ?? 'unknown'}`, { text, rest: durationText(recoveryS, t) });
}

const paceText = (zone: StepZone, paces: ZonePaces): string | null =>
  zone === 'W' || zone === 'race' ? null : zone === 'E' ? `${formatMinSec(paces.E.fast)}–${formatPace(paces.E.slow)}` : formatPace(paces[zone]);

/** A walk says it in its text and the race in its title; short fast runs without a distance are strides, not R reps. */
const zoneName = ({ zone, distanceM }: Step, t: TFunction): string | null =>
  zone === 'W' || zone === 'race' ? null : zone === 'R' && !distanceM ? t('session.strides') : t(`zones.${zone}.name`);

/** The last step of a session has nothing to recover for. */
const withoutRecovery = (step: Step): Step => ({ ...step, recoveryM: undefined, recoveryS: undefined, recovery: undefined });

/** One line per step, a repeated block written once. */
export const sessionLines = (session: Session, paces: ZonePaces, t: TFunction): SessionLine[] =>
  groupSteps(session.steps).flatMap(({ times, steps }, g, groups) =>
    steps.map((step, i) => ({
      zone: step.zone,
      name: zoneName(step, t),
      text: stepText(times === 1 && g === groups.length - 1 && (step.repeat ?? 1) === 1 ? withoutRecovery(step) : step, t),
      pace: paceText(step.zone, paces),
      ...(times > 1 && i === 0 ? { times, blockLines: steps.length } : {}),
    })),
  );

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

/** Fast zones of a quality or long session in step order, each once; strides (R without a distance) do not count. */
export function mainZones({ kind, steps }: Session): MainZone[] {
  if (kind !== 'quality' && kind !== 'long') return [];
  const fast = steps.filter(({ zone, distanceM }) => zone !== 'R' || distanceM).map((s) => s.zone);
  return [...new Set(fast.filter((z) => z !== 'E' && z !== 'W' && z !== 'race'))];
}

/** The zone of the session's color bar: the main zone with the most km (the first on a tie), else E; none for a race. */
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
  tags: [...(session.optional ? [t('session.optional')] : []), ...(session.raceSlot ? [t('session.raceSlot')] : [])],
  lines: sessionLines(session, paces, t),
});

/** A walk has no zone badge, so its text says it. */
export const lineLabel = ({ zone, text }: SessionLine, t: TFunction): string => (zone === 'W' ? t('session.walk', { text }) : text);

/** The line as VoiceOver reads it: no "×", "4:47", "–" or "/km", which it reads badly. */
export function spokenLine(line: SessionLine, t: TFunction): string {
  const { zone, name, pace } = line;
  const words = (text: string) =>
    text
      .replace('×', t('session.spokenTimes'))
      .replace(/(\d+):(\d\d)/g, (_, min: string, sec: string) => t('zones.spokenPace', { min, sec: Number(sec) }));
  const [from, to] = (pace ?? '').replace('/km', '').split('–').map(words);
  return [
    ...(name ? [zone, name] : []),
    words(lineLabel(line, t)),
    ...(pace ? [t('session.spokenPace', { pace: to ? t('zones.spokenRange', { from, to }) : from })] : []),
  ].join(', ');
}
