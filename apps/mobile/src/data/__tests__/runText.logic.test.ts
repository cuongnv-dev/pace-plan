import i18n from '@/i18n';

import { runText } from '../runText.logic';
import { runLog } from '../testData';

describe('runText', () => {
  it('shows km and time, then start, pace and heart rate; the label has no "5:29/km"', () => {
    expect(runText(runLog(), i18n.t)).toEqual({
      title: '8,2 km · 45 phút',
      detail: '06:12 · 5:29/km · nhịp tim 148',
      label: '8,2 km, 45 phút, 06:12, 5 phút 29 giây mỗi km, nhịp tim 148',
    });
  });

  it('a run without a heart rate says nothing about it', () => {
    const { detail, label } = runText(runLog({ avgHr: null }), i18n.t);
    expect(detail).toBe('06:12 · 5:29/km');
    expect(label).toBe('8,2 km, 45 phút, 06:12, 5 phút 29 giây mỗi km');
  });

  it.each([
    [21137, 6330, '21,1 km · 1 giờ 46 phút'],
    [9970, 3600, '10 km · 1 giờ'],
  ])('%i m in %i s: one decimal at most', (distanceM, durationS, title) => {
    expect(runText(runLog({ distanceM, durationS }), i18n.t).title).toBe(title);
  });
});
