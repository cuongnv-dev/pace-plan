import { describe, expect, it } from 'vitest';
import { vdotUpdate, type VdotPoint } from '../src/index';

const before: VdotPoint = { vdot: 50, appliedOn: '2026-11-01', resultDate: null };
const on = '2026-12-17';
const run = (vdot: number, over: Partial<Parameters<typeof vdotUpdate>[0]> = {}) =>
  vdotUpdate({ result: { vdot, date: on }, badConditions: false, before, on, ...over });

describe('vdotUpdate', () => {
  it.each([
    ['51.3 raises', run(51.3), { kind: 'raise', vdot: 51.3, capped: false }],
    ['+2 raises, not capped', run(52), { kind: 'raise', vdot: 52, capped: false }],
    ['+4 is cut to +2', run(54), { kind: 'raise', vdot: 52, capped: true }],
    ['21 days after the last change', run(51.3, { before: { ...before, appliedOn: '2026-11-26' } }), { kind: 'raise', vdot: 51.3, capped: false }],
    ['20 days after the last change', run(51.3, { before: { ...before, appliedOn: '2026-11-27' } }), { kind: 'keep', reason: 'tooSoon', from: '2026-12-18' }],
    ['same VDOT', run(50), { kind: 'keep', reason: 'same' }],
    ['1 lower is noise', run(49), { kind: 'keep', reason: 'noise' }],
    ['1 lower in floats is noise', run(49.3, { before: { ...before, vdot: 50.3 } }), { kind: 'keep', reason: 'noise' }],
    ['more than 1 lower', run(48.9), { kind: 'lower', vdot: 48.9 }],
    ['lower never waits', run(48.9, { before: { ...before, appliedOn: '2026-12-16' } }), { kind: 'lower', vdot: 48.9 }],
    ['lower with bad conditions', run(47, { badConditions: true }), { kind: 'keep', reason: 'badConditions' }],
    ['higher with bad conditions', run(51.3, { badConditions: true }), { kind: 'raise', vdot: 51.3, capped: false }],
    ['84 days old', run(54, { result: { vdot: 54, date: '2026-09-24' } }), { kind: 'raise', vdot: 52, capped: true }],
    ['85 days old', run(54, { result: { vdot: 54, date: '2026-09-23' } }), { kind: 'keep', reason: 'old' }],
    ['on the date of the current result', run(54, { before: { ...before, resultDate: '2026-12-10' }, result: { vdot: 54, date: '2026-12-10' } }), { kind: 'keep', reason: 'old' }],
    ['a day after the current result', run(54, { before: { ...before, resultDate: '2026-12-10' }, result: { vdot: 54, date: '2026-12-11' } }), { kind: 'raise', vdot: 52, capped: true }],
    ['a result dated after `on` (correction) is not old', run(51.3, { result: { vdot: 51.3, date: '2026-12-20' } }), { kind: 'raise', vdot: 51.3, capped: false }],
    ['old comes before bad conditions', run(47, { badConditions: true, result: { vdot: 47, date: '2026-09-23' } }), { kind: 'keep', reason: 'old' }],
    ['old comes before the 3 weeks', run(54, { before: { ...before, appliedOn: '2026-12-16' }, result: { vdot: 54, date: '2026-09-23' } }), { kind: 'keep', reason: 'old' }],
    ['old comes before the same VDOT', run(50, { result: { vdot: 50, date: '2026-09-23' } }), { kind: 'keep', reason: 'old' }],
    ['no VDOT yet', run(38, { before: null }), { kind: 'first', vdot: 38 }],
  ])('%s', (_name, got, want) => {
    expect(got).toEqual(want);
  });
});
