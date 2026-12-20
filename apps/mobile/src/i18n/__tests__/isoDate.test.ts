import { fromIsoDate, toIsoDate, toTime } from '../isoDate';

describe('fromIsoDate', () => {
  it('is local midnight of that day, the inverse of toIsoDate', () => {
    const d = fromIsoDate('2026-01-05');
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 0, 5, 0]);
    expect(toIsoDate(d)).toBe('2026-01-05');
  });
});

describe('toIsoDate', () => {
  it('writes the local calendar date as YYYY-MM-DD', () => {
    expect(toIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});

describe('toTime', () => {
  it('writes the local time as HH:MM', () => {
    expect(toTime(new Date(2026, 0, 5, 6, 5, 59))).toBe('06:05');
  });
});
