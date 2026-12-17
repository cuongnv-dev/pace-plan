import type { VdotUpdate } from '@paceplan/core';

import i18n from '@/i18n';

import { initialValues, proposalView } from '../newResult.logic';

const KEEP = 'Giữ VDOT 50,0';
const NEAR = 'Kết quả gần bằng VDOT hiện tại.';

describe('proposalView', () => {
  it.each<[string, VdotUpdate, number, string, string[], boolean]>([
    ['raise', { kind: 'raise', vdot: 51.3, capped: false }, 51.3, 'VDOT 50,0 → 51,3', [], true],
    ['raise, capped', { kind: 'raise', vdot: 52, capped: true }, 54, 'VDOT 50,0 → 52,0', ['Mỗi lần chỉ tăng tối đa 2 điểm. Lần tăng sau cần một kết quả mới.'], true],
    ['lower', { kind: 'lower', vdot: 47.5 }, 47.5, 'VDOT 50,0 → 47,5', ['Gần đây bạn có bị ốm hoặc nghỉ tập không?'], true],
    ['tooSoon', { kind: 'keep', reason: 'tooSoon', from: '2026-12-18' }, 51.3, KEEP, ['Cần giữ pace ít nhất 3 tuần. Có thể tăng VDOT từ 18/12/2026.'], false],
    ['same', { kind: 'keep', reason: 'same' }, 50, KEEP, [NEAR], false],
    ['noise', { kind: 'keep', reason: 'noise' }, 49.5, KEEP, [NEAR], false],
    ['badConditions', { kind: 'keep', reason: 'badConditions' }, 47.5, KEEP, ['Điều kiện xấu nên kết quả này không tính.'], false],
    ['old', { kind: 'keep', reason: 'old' }, 54, KEEP, ['Cần một kết quả mới hơn kết quả đang dùng, và không quá 12 tuần.'], false],
  ])('%s', (_name, update, result, title, notes, canApply) => {
    const own = `VDOT của kết quả này: ${result.toFixed(1).replace('.', ',')} (ước tính)`;
    expect(proposalView(update, { from: 50, result }, i18n.t)).toEqual({ title, notes: [own, ...notes], canApply });
  });
});

describe('initialValues', () => {
  it('reads the distance and the local day of a link', () => {
    expect(initialValues({ distance: 'HM', date: '2026-12-13' })).toEqual({ distance: 'HM', date: new Date(2026, 11, 13) });
  });

  it('leaves out what is missing or not valid, so the form keeps its defaults', () => {
    expect(initialValues({})).toEqual({});
    expect(initialValues({ distance: '7K', date: 'hôm qua' })).toEqual({});
  });
});
