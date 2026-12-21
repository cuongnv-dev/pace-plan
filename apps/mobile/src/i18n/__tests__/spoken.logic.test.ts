import i18n from '@/i18n';

import { spokenText } from '../spoken.logic';

describe('spokenText', () => {
  it.each([
    // ranges
    ['Khoảng 50–55 phút', 'Khoảng 50 đến 55 phút'],
    ['Khoảng 1 giờ 10 phút – 1 giờ 20 phút', 'Khoảng 1 giờ 10 phút đến 1 giờ 20 phút'],
    ['10,5–12,3 km/h', '10,5 đến 12,3 km/h'],
    ['4–5 tuần', '4 đến 5 tuần'],
    // changes
    ['VDOT 45,0 → 47,0', 'VDOT từ 45,0 lên 47,0'],
    ['VDOT 50,0 → 49,9', 'VDOT từ 50,0 xuống 49,9'],
    ['VDOT 9,5 → 10,0', 'VDOT từ 9,5 lên 10,0'],
    // times and paces
    ['5 km trong 25:30', '5 km trong 25 phút 30 giây'],
    ['5 km trong 20:00', '5 km trong 20 phút'],
    ['0:45', '45 giây'],
    ['Gợi ý: 1:45:00', 'Gợi ý: 1 giờ 45 phút'],
    ['2:00:00', '2 giờ'],
    ['3:05:07', '3 giờ 5 phút 7 giây'],
    ['7:00/km', '7 phút mỗi km'],
    ['7:14–8:00/km', '7 phút 14 giây đến 8 phút mỗi km'],
    // done of planned
    ['Đã chạy 12/40 km (30%)', 'Đã chạy 12 trên 40 km (30 phần trăm)'],
    ['Đã chạy 8,2/40 km (21%)', 'Đã chạy 8,2 trên 40 km (21 phần trăm)'],
    // the dot has no pause: the year and the time would run together
    ['Half marathon · 26/04/2027 · 2:00:00', 'Half marathon, 26/04/2027, 2 giờ'],
  ])('says "%s" as "%s"', (text, spoken) => {
    expect(spokenText(text, i18n.t)).toBe(spoken);
  });

  it.each(['Tổng: 40 km', 'Ngày đua 26/04/2027', 'cao nhất 42 km/tuần', '12,5 km/h', 'Hôm nay – nghỉ', '–', 'Half marathon'])('leaves "%s" as it is', (text) => {
    expect(spokenText(text, i18n.t)).toBe(text);
  });
});
