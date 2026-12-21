import { RACE_DISTANCE_M, type VdotUpdate } from '@paceplan/core';

import { readForm, resultValues } from '@/components/ResultForm/resultForm.logic';
import i18n from '@/i18n';

import { initialValues, proposalView } from '../newResult.logic';

const KEEP = 'Giữ VDOT 50,0';
const NEAR = 'Kết quả gần bằng VDOT hiện tại.';

describe('proposalView', () => {
  it.each<[string, VdotUpdate, number, string, string[], boolean]>([
    ['raise', { kind: 'raise', vdot: 51.3, capped: false }, 51.3, 'VDOT 50,0 → 51,3', [], true],
    ['raise, capped', { kind: 'raise', vdot: 52, capped: true }, 54, 'VDOT 50,0 → 52,0', ['Mỗi lần chỉ tăng tối đa 2 điểm. Lần tăng sau cần một kết quả mới.'], true],
    ['lower', { kind: 'lower', vdot: 47.5 }, 47.5, 'VDOT 50,0 → 47,5', ['Gần đây bạn có bị ốm hoặc nghỉ tập không?'], true],
    ['tooSoon', { kind: 'keep', reason: 'tooSoon', from: '2026-12-18' }, 51.3, KEEP, ['Cần tập với pace hiện tại ít nhất 3 tuần, nên kết quả này chưa được lưu. Hãy nhập lại từ 18/12/2026.'], false],
    ['same', { kind: 'keep', reason: 'same' }, 50, KEEP, [NEAR], false],
    ['noise', { kind: 'keep', reason: 'noise' }, 49.5, KEEP, [NEAR], false],
    ['badConditions', { kind: 'keep', reason: 'badConditions' }, 47.5, KEEP, ['Kết quả thấp hơn trong điều kiện xấu không làm giảm VDOT.'], false],
    ['old', { kind: 'keep', reason: 'old' }, 54, KEEP, ['Cần một kết quả mới hơn kết quả đang dùng và không cũ quá 12 tuần.'], false],
  ])('%s', (_name, update, result, title, notes, canApply) => {
    const own = `VDOT của kết quả này: ${result.toFixed(1).replace('.', ',')} (ước tính)`;
    expect(proposalView(update, { from: 50, result }, i18n.t)).toEqual({
      title, notes: [own, ...notes], canApply,
      ...(!canApply && { zonesTitle: `Pace theo kết quả này (VDOT ${result.toFixed(1).replace('.', ',')}), chưa áp dụng` }), // A8
    });
  });
});

describe('proposalView of a correction', () => {
  it.each(['same', 'noise'] as const)('%s: compares with the VDOT that comes back, not the wrong one', (reason) => {
    const { title, notes } = proposalView({ kind: 'keep', reason }, { from: 38, result: 49.5, back: 50 }, i18n.t);
    expect(title).toBe('VDOT 38,0 → 50,0');
    expect(notes.at(-1)).toBe('Kết quả gần bằng VDOT trước đó.');
  });

  it.each<[string, VdotUpdate, string]>([
    ['tooSoon: no date, it may be past', { kind: 'keep', reason: 'tooSoon', from: '2026-11-22' }, 'Lúc đó bạn chưa tập đủ 3 tuần với VDOT trước. Nếu nay đã đủ, hãy lưu sửa đổi rồi nhập lại như một kết quả mới.'],
    ['old: compares with the result before the wrong one', { kind: 'keep', reason: 'old' }, 'Ngày chạy phải sau kết quả trước đó và không cũ quá 12 tuần.'],
  ])('%s', (_name, update, note) => {
    expect(proposalView(update, { from: 38, result: 51.3, back: 50 }, i18n.t).notes.at(-1)).toBe(note);
  });
});

describe('resultValues', () => {
  it.each([...Object.values(RACE_DISTANCE_M), 1500, 10555.5, 21100, 12345.678])('%d m reads back as the same result', (distanceM) => {
    const result = { distanceM, durationS: Math.round(distanceM * 0.3), date: '2026-12-01' };
    expect(readForm(resultValues(result), new Date(2026, 11, 17))).toEqual({ ok: true, result, warnings: [] });
  });
});

describe('initialValues', () => {
  it('reads the distance and the local day of a link', () => {
    expect(initialValues({ distance: 'HM', date: '2026-12-13' })).toEqual({ distance: 'HM', date: new Date(2026, 11, 13) });
  });

  it.each<[string | string[]]>([['NaN-NaN-NaN'], [['2026-12-01', '2026-12-02']], [['2026-12-01']], ['+002026-12-01'], ['2026-12-01T00:00']])('takes no date from %j (A52)', (date) => {
    expect(initialValues({ date })).toEqual({});
  });

  it('leaves out what is missing or not valid, so the form keeps its defaults', () => {
    expect(initialValues({})).toEqual({});
    for (const date of ['hôm qua', '2026-02-30', '2026-13-01', '2026-2-3']) expect(initialValues({ distance: '7K', date })).toEqual({});
  });
});
