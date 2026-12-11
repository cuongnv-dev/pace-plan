import { describe, expect, it } from 'vitest';
import { planCalendar } from '../../src/index';

const RACE_SUNDAY = '2027-03-07';

describe('planCalendar start days', () => {
  it('starts week 1 on a Monday with no leftover days', () => {
    const cal = planCalendar('2026-12-14', RACE_SUNDAY);
    expect(cal.week0).toBeNull();
    expect(cal.weeks).toHaveLength(12);
    expect(cal.weeks[0]).toEqual({ index: 1, start: '2026-12-14', days: 7 });
  });

  it('makes 4 or more leftover days a partial week 1 (Thursday start)', () => {
    const cal = planCalendar('2026-12-10', RACE_SUNDAY);
    expect(cal.week0).toBeNull();
    expect(cal.weeks).toHaveLength(13);
    expect(cal.weeks[0]).toEqual({ index: 1, start: '2026-12-10', days: 4 });
    expect(cal.weeks[1]).toEqual({ index: 2, start: '2026-12-14', days: 7 });
  });

  it('makes fewer than 4 leftover days week 0, not counted in N (Friday start)', () => {
    const cal = planCalendar('2026-12-11', RACE_SUNDAY);
    expect(cal.week0).toEqual({ start: '2026-12-11', days: 3 });
    expect(cal.weeks).toHaveLength(12);
    expect(cal.weeks[0]).toEqual({ index: 1, start: '2026-12-14', days: 7 });
  });

  it('ends the last week on race day', () => {
    const sunday = planCalendar('2026-12-14', RACE_SUNDAY).weeks.at(-1);
    expect(sunday).toEqual({ index: 12, start: '2027-03-01', days: 7 });
    const wednesday = planCalendar('2026-12-14', '2027-03-03').weeks.at(-1);
    expect(wednesday).toEqual({ index: 12, start: '2027-03-01', days: 3 });
  });
});
