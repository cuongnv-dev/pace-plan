import { describe, expect, it } from 'vitest';
import { parseDuration, parseKm, raceTimeForVdot, shownVdot, validateResult, VDOT_LIMITS, vdotFromResult } from '../src/index';

describe('parseDuration', () => {
  it('reads mm:ss and h:mm:ss as seconds', () => {
    expect(parseDuration('20:00')).toBe(1200);
    expect(parseDuration('1:45:30')).toBe(6330);
  });

  it('reads two parts as mm:ss, never h:mm (Review Focus 1)', () => {
    expect(parseDuration('1:45')).toBe(105);
  });

  it('allows more than 59 minutes in mm:ss', () => {
    expect(parseDuration('75:10')).toBe(4510);
  });

  it('accepts leading zeros', () => {
    expect(parseDuration('01:05')).toBe(65);
    expect(parseDuration('01:02:03')).toBe(3723);
  });

  it('ignores spaces around the text', () => {
    expect(parseDuration(' 20:00 ')).toBe(1200);
  });

  it.each(['20:75', '1:60:00', 'abc', '', '20', '20:0', '1:2:03', '-1:00', '20:00:00:00', '20.5:00'])(
    'returns null for %j',
    (text) => {
      expect(parseDuration(text)).toBeNull();
    },
  );
});

describe('parseKm', () => {
  it('reads a decimal comma or dot, returns meters (Review Focus 3)', () => {
    expect(parseKm('21,0975')).toBe(21097.5);
    expect(parseKm('21.0975')).toBe(21097.5);
    expect(parseKm('10')).toBe(10000);
    expect(parseKm(' 5 ')).toBe(5000);
  });

  it.each(['', 'abc', '1,2,3', '-5', ',5', '5,', '1 000'])('returns null for %j', (text) => {
    expect(parseKm(text)).toBeNull();
  });
});

describe('validateResult', () => {
  const today = '2026-12-11';
  const ok = { distanceM: 5000, durationS: 1200, date: today };

  it('accepts a fresh in-range result with no warnings', () => {
    expect(validateResult(ok, today)).toEqual({ ok: true, warnings: [] });
  });

  it('accepts the distance and duration bounds', () => {
    expect(validateResult({ ...ok, distanceM: 1500, durationS: 360 }, today).ok).toBe(true);
    expect(validateResult({ ...ok, distanceM: 42195, durationS: 12600 }, today).ok).toBe(true);
    expect(validateResult({ ...ok, distanceM: 1500, durationS: 210 }, today).ok).toBe(true);
  });

  it('rejects distances outside 1500 m to 42195 m', () => {
    expect(validateResult({ ...ok, distanceM: 1499 }, today)).toEqual({ ok: false, error: 'distanceOutOfRange' });
    expect(validateResult({ ...ok, distanceM: 42196 }, today)).toEqual({ ok: false, error: 'distanceOutOfRange' });
  });

  it('rejects durations outside 210 s to 21600 s', () => {
    expect(validateResult({ ...ok, durationS: 209 }, today)).toEqual({ ok: false, error: 'durationOutOfRange' });
    expect(validateResult({ ...ok, durationS: 21601 }, today)).toEqual({ ok: false, error: 'durationOutOfRange' });
  });

  it('lets 21600 s through the duration check (no distance gives a VDOT ≥ 30 in 6 h, so VDOT rejects it)', () => {
    expect(validateResult({ ...ok, distanceM: 42195, durationS: 21600 }, today)).toEqual({ ok: false, error: 'vdotOutOfRange' });
  });

  it('rejects VDOT outside VDOT_LIMITS', () => {
    for (const [distanceM, durationS] of [[5000, Math.ceil(raceTimeForVdot(5000, 29.9))], [1500, 21600], [42195, 210]] as const) {
      expect(validateResult({ ...ok, distanceM, durationS }, today)).toEqual({ ok: false, error: 'vdotOutOfRange' });
    }
  });

  it('keeps both VDOT limits inside the accepted range, as shown with one decimal', () => {
    // raceTimeForVdot is within 0.05 s; ±0.06 s lands just inside or just outside each limit.
    const atMin = raceTimeForVdot(5000, VDOT_LIMITS.min - 0.05);
    const atMax = raceTimeForVdot(5000, VDOT_LIMITS.max + 0.05);
    expect(validateResult({ ...ok, durationS: atMin - 0.06 }, today).ok).toBe(true);
    expect(validateResult({ ...ok, durationS: atMin + 0.06 }, today).ok).toBe(false);
    expect(validateResult({ ...ok, durationS: atMax + 0.06 }, today).ok).toBe(true);
    expect(validateResult({ ...ok, durationS: atMax - 0.06 }, today).ok).toBe(false);
  });

  it('accepts a result shown as VDOT 30.0 (A47): 10 km in 1:03:49 is 29.9986', () => {
    expect(vdotFromResult(10000, 3829)).toBeLessThan(VDOT_LIMITS.min);
    expect(shownVdot(10000, 3829)).toBe(30);
    expect(validateResult({ ...ok, distanceM: 10000, durationS: 3829 }, today).ok).toBe(true);
  });

  it('rejects a date in the future (Review Focus 4)', () => {
    expect(validateResult({ ...ok, date: '2026-12-12' }, today)).toEqual({ ok: false, error: 'dateInFuture' });
  });

  it('warns at 43 days, marks stale at 85 days, and still accepts', () => {
    expect(validateResult({ ...ok, date: '2026-11-29' }, today)).toEqual({ ok: true, warnings: [] }); // 12 days
    expect(validateResult({ ...ok, date: '2026-10-30' }, today)).toEqual({ ok: true, warnings: [] }); // 42 days
    expect(validateResult({ ...ok, date: '2026-10-29' }, today)).toEqual({ ok: true, warnings: ['resultAging'] }); // 43
    expect(validateResult({ ...ok, date: '2026-09-18' }, today)).toEqual({ ok: true, warnings: ['resultAging'] }); // 84
    expect(validateResult({ ...ok, date: '2026-09-17' }, today)).toEqual({ ok: true, warnings: ['resultStale'] }); // 85
  });

  it.each(['', 'abc', '2026-13-01', '2026-1-5', '2026-02-30'])('throws on a bad date %j (dates come from a picker, never typed)', (date) => {
    expect(() => validateResult({ ...ok, date }, today)).toThrow(RangeError);
    expect(() => validateResult(ok, date)).toThrow(RangeError);
  });

  it('rejects a NaN duration as out of range', () => {
    expect(validateResult({ ...ok, durationS: Number.NaN }, today).ok).toBe(false);
  });

  it('counts days across a month and year boundary in calendar days', () => {
    expect(validateResult({ ...ok, date: '2026-11-19' }, '2027-01-01')).toEqual({ ok: true, warnings: ['resultAging'] }); // 43
  });
});
