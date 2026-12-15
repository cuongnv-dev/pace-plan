import { describe, expect, it } from 'vitest';
import { fmCalendar, weeksToRace } from '../../../src/plan/fm/calendar';

describe('fmCalendar', () => {
  it('starts every week on the race weekday; race week holds days 7…1 and race day (8 days)', () => {
    const c = fmCalendar('2026-12-27', '2027-05-02'); // Sunday → Sunday, 126 days
    expect(c.week0).toBeNull();
    expect(c.weeks).toHaveLength(18);
    expect(c.weeks[0]).toEqual({ index: 1, start: '2026-12-27', days: 7 });
    expect(c.weeks.at(-1)).toEqual({ index: 18, start: '2027-04-25', days: 8 });
  });
  it('makes < 4 leftover days week 0 and ≥ 4 a partial week 1 (race Wednesday)', () => {
    expect(fmCalendar('2027-01-04', '2027-04-07').week0).toEqual({ start: '2027-01-04', days: 2 });
    expect(fmCalendar('2027-01-01', '2027-04-07').weeks[0]).toEqual({ index: 1, start: '2027-01-01', days: 5 });
  });
});

describe('weeksToRace', () => {
  it('counts the last calendar week as week 1', () => {
    expect([weeksToRace(18, 1), weeksToRace(18, 18), weeksToRace(22, 1)]).toEqual([18, 1, 22]);
  });
});
