import { describe, expect, it } from 'vitest';
import data from './fixtures/vdoto2.json';

type Fixture = {
  capturedAt: string;
  source: string;
  results: {
    distanceM: number;
    durationS: number;
    vdot: number;
    paces: { E: { fast: number; slow: number }; M: number; T: number; I: number; R: number };
  }[];
};

// Hand-typed from vdoto2.com (owner, no scraping); test data only, never bundled in the app.
const fixture: Fixture = data;

describe('vdoto2 reference fixtures', () => {
  it('records when and where the values were captured', () => {
    expect(fixture.capturedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(fixture.source).toBe('https://vdoto2.com/calculator');
  });

  it('has at least 10 results and one with a fitness score near 52', () => {
    expect(fixture.results.length).toBeGreaterThanOrEqual(10);
    expect(fixture.results.some((r) => r.vdot >= 51.5 && r.vdot <= 52.5)).toBe(true);
  });

  // Catches typing slips: paces in s/km, slowest to fastest E > M > T > I > R.
  it.each(fixture.results.map((r) => [r.distanceM, r.durationS, r] as const))(
    '%s m in %s s has paces ordered E > M > T > I > R',
    (_d, _t, r) => {
      const { E, M, T, I, R } = r.paces;
      expect(E.slow).toBeGreaterThan(E.fast);
      expect(E.fast).toBeGreaterThan(M);
      expect(M).toBeGreaterThan(T);
      expect(T).toBeGreaterThan(I);
      expect(I).toBeGreaterThan(R);
      expect(R).toBeGreaterThan(0);
    },
  );
});
