import { vdotFromResult } from '@paceplan/core';
import { formatDuration, formatDurationInput, isUnchanged, readForm, toIsoDate, type FormValues } from '../resultForm.logic';

const today = new Date(2026, 11, 11, 9, 30); // local time
const base: FormValues = { distance: '5K', customKm: '', duration: '19:17', date: today };

describe('toIsoDate', () => {
  it('writes the local calendar date as YYYY-MM-DD', () => {
    expect(toIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('formatDuration', () => {
  it('writes m:ss under an hour and h:mm:ss from an hour', () => {
    expect(formatDuration(210)).toBe('3:30');
    expect(formatDuration(21600)).toBe('6:00:00');
    expect(formatDuration(3725)).toBe('1:02:05');
  });
});

describe('readForm', () => {
  it('reads a preset distance and a valid time', () => {
    expect(readForm(base, today)).toEqual({
      ok: true,
      result: { distanceM: 5000, durationS: 1157, date: '2026-12-11' },
      warnings: [],
    });
  });

  it('uses the HM and FM distances in meters', () => {
    const hm = readForm({ ...base, distance: 'HM', duration: '1:40:00' }, today);
    expect(hm.ok && hm.result.distanceM).toBe(21097.5);
    const fm = readForm({ ...base, distance: 'FM', duration: '3:30:00' }, today);
    expect(fm.ok && fm.result.distanceM).toBe(42195);
  });

  it('reads a custom distance with a decimal comma', () => {
    const r = readForm({ ...base, distance: 'custom', customKm: '21,0975', duration: '1:45:00' }, today);
    expect(r.ok && r.result.distanceM).toBe(21097.5);
  });

  it('flags bad syntax on both fields at once', () => {
    expect(readForm({ ...base, distance: 'custom', customKm: 'abc', duration: '1h' }, today)).toEqual({
      ok: false,
      errors: { distance: 'distanceInvalid', duration: 'durationInvalid' },
    });
  });

  it('ignores the custom km field when a preset is picked', () => {
    expect(readForm({ ...base, customKm: 'abc' }, today).ok).toBe(true);
  });

  it('puts range errors on their field', () => {
    expect(readForm({ ...base, distance: 'HM', duration: '1:45' }, today)).toEqual({
      ok: false,
      errors: { duration: 'durationOutOfRange' },
    });
    expect(readForm({ ...base, distance: 'custom', customKm: '1,4' }, today)).toEqual({
      ok: false,
      errors: { distance: 'distanceOutOfRange' },
    });
  });

  it('puts VDOT and date errors on the result', () => {
    expect(vdotFromResult(5000, 32 * 60)).toBeLessThan(30);
    expect(readForm({ ...base, duration: '32:00' }, today)).toEqual({ ok: false, errors: { result: 'vdotOutOfRange' } });
    expect(readForm({ ...base, date: new Date(2026, 11, 12) }, today)).toEqual({ ok: false, errors: { result: 'dateInFuture' } });
  });

  it('passes the age warning through', () => {
    const r = readForm({ ...base, date: new Date(2026, 9, 22) }, today); // 50 days
    expect(r.ok && r.warnings).toEqual(['resultAging']);
  });
});

describe('formatDurationInput', () => {
  it('inserts colons from the right as digits are typed', () => {
    expect(formatDurationInput('1', '')).toBe('1');
    expect(formatDurationInput('19', '1')).toBe('19');
    expect(formatDurationInput('191', '19')).toBe('1:91');
    expect(formatDurationInput('1:917', '1:91')).toBe('19:17');
    expect(formatDurationInput('14550', '')).toBe('1:45:50');
    expect(formatDurationInput('145000', '')).toBe('14:50:00');
  });

  it('keeps at most 6 digits (hh:mm:ss)', () => {
    expect(formatDurationInput('14:50:001', '14:50:00')).toBe('14:50:00');
  });

  it('drops everything but digits (paste "1:45:00", stray letters)', () => {
    expect(formatDurationInput('1:45:00', '')).toBe('1:45:00');
    expect(formatDurationInput('1h45', '')).toBe('1:45');
  });

  it('removes a digit when backspace deletes a colon, so deleting never gets stuck', () => {
    expect(formatDurationInput('1:4500', '1:45:00')).toBe('14:50');
    expect(formatDurationInput('19:1', '19:17')).toBe('1:91');
    expect(formatDurationInput('', '1')).toBe('');
  });
});

describe('isUnchanged', () => {
  const values: FormValues = { distance: '5K', customKm: '', duration: '19:17', date: new Date(2026, 11, 11) };

  it('is true for the same text and for an equal date in a new Date object', () => {
    expect(isUnchanged(values, { duration: '19:17' })).toBe(true);
    expect(isUnchanged(values, { date: new Date(2026, 11, 11) })).toBe(true);
  });

  it('is false when any field differs', () => {
    expect(isUnchanged(values, { duration: '19:18' })).toBe(false);
    expect(isUnchanged(values, { distance: '10K' })).toBe(false);
    expect(isUnchanged(values, { date: new Date(2026, 11, 10) })).toBe(false);
  });
});
