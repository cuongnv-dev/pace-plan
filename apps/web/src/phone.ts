type ScreenId = 'today' | 'plan' | 'pace' | 'profile' | 'session' | 'run';
/** A tappable part of a screenshot, in points of the app (402 wide), from the top of the scrolled picture. */
type Spot = { to: ScreenId; label: string; x: number; y: number; w: number; h: number };
type Screen = { height: number; alt: string; tab?: true; spots?: Spot[]; back?: ScreenId };

// Pictures: the app's own screens on an iPhone 18 Pro simulator, joined where the screen scrolls; 804 px wide = 402 pt.
const SCREENS: Record<ScreenId, Screen> = {
  today: {
    height: 1801, tab: true, alt: 'Màn hình Hôm nay: tuần 11, đã chạy 20 trên 54 km; bài hôm nay là Interval, 4 lần 1 km ở pace 4:30, đã chạy 9,35 km',
    spots: [{ to: 'session', label: 'Mở bài hôm nay', x: 16, y: 354, w: 370, h: 428 }, { to: 'run', label: 'Mở buổi chạy hôm nay', x: 16, y: 832, w: 370, h: 60 }],
  },
  plan: { height: 3060, tab: true, alt: 'Màn hình Giáo án: từng tuần, mỗi ngày một dòng với loại bài, số km giáo án và số km đã chạy', spots: [{ to: 'session', label: 'Mở bài Interval ngày 22', x: 18, y: 183, w: 368, h: 52 }] },
  pace: { height: 1955, tab: true, alt: 'Màn hình Pace: VDOT 42,1, pace của năm vùng và lịch sử VDOT' },
  profile: { height: 1920, tab: true, alt: 'Màn hình Hồ sơ: mục tiêu half marathon 1:45:00, Apple Health đã kết nối, trợ giúp và pháp lý' },
  session: { height: 1804, back: 'today', alt: 'Màn hình Bài tập: Interval 9,4 km, buổi chạy đã ghép và lời khuyên cho bài', spots: [{ to: 'run', label: 'Xem chi tiết buổi chạy', x: 16, y: 602, w: 370, h: 78 }] },
  run: { height: 1420, back: 'today', alt: 'Màn hình Buổi chạy: 9,35 km, 53 phút 52 giây, pace 5:46, nhịp tim trung bình 161, đã ghép với bài Interval', spots: [{ to: 'session', label: 'Mở bài tập trong ngày', x: 16, y: 424, w: 370, h: 60 }] },
};
const TABS: [ScreenId, string][] = [['today', 'Hôm nay'], ['plan', 'Giáo án'], ['pace', 'Pace'], ['profile', 'Hồ sơ']];
const STOPS: { id: ScreenId; title: string; text: string }[] = [
  { id: 'today', title: 'Mở app là thấy bài hôm nay', text: 'App hiện chi tiết bài tập hôm nay của bạn. Lịch tập của tuần hiện tại cũng hiện ở phía trên để bạn dễ dàng theo dõi lịch tập của mình.' },
  { id: 'session', title: 'Biết bài tập để làm gì', text: 'Mỗi bài có lời khuyên ngắn, ví dụ với Interval là đừng chạy quá nhanh ở mấy lần đầu.' },
  { id: 'run', title: 'Buổi tập sẽ tự đồng bộ vào app sau khi hoàn thành', text: 'PacePlan đọc buổi chạy từ Apple Health và ghép với bài của ngày đó. Đồng hồ nào ghi được vào Apple Health đều dùng được.' },
  { id: 'plan', title: 'Cả giáo án, từng tuần một', text: 'Số km giáo án đứng cạnh số km bạn đã chạy, đến tận ngày đua.' },
  { id: 'pace', title: 'Pace đổi theo kết quả mới', text: 'Chạy một giải tốt hơn thì nhập vào. App cập nhật năm vùng pace và giữ lại lịch sử.' },
];

export function startPhone(phone: HTMLElement, stops: HTMLElement) {
  const at = (n: number) => `calc(var(--pt) * ${n})`;
  phone.innerHTML = `<div class="glass"><div class="scroll" tabindex="0" role="region"></div><img class="status" src="./img/status.webp" alt="" width="804" height="116"><span class="island"></span><div class="bottom"></div></div>`;
  const scroll = phone.querySelector('.scroll') as HTMLElement;
  const bottom = phone.querySelector('.bottom') as HTMLElement;
  let from: ScreenId = 'today'; // the tab a sheet closes back to

  stops.innerHTML = STOPS.map((s) => `<button type="button" data-to="${s.id}"><strong>${s.title}</strong><span>${s.text}</span></button>`).join('');

  function open(id: ScreenId) {
    const s = SCREENS[id];
    if (s.tab) from = id;
    scroll.setAttribute('aria-label', s.alt);
    scroll.innerHTML = `<div class="shot" style="padding-top:${id === 'plan' ? at(44) : at(58)};padding-bottom:${at(s.tab ? 100 : 110)}"><div class="shot-in"><img src="./img/${id}.webp" width="804" height="${s.height}" alt="${s.alt}">${(s.spots ?? [])
      .map((p) => `<button type="button" class="spot" data-to="${p.to}" aria-label="${p.label}" style="left:${at(p.x)};top:${at(p.y)};width:${at(p.w)};height:${at(p.h)}"></button>`)
      .join('')}</div></div>`;
    scroll.scrollTop = 0;
    bottom.className = `bottom ${id === 'pace' ? 'solid tall' : s.tab ? '' : 'solid'}`;
    bottom.innerHTML = s.tab
      ? `${id === 'pace' ? '<a class="cta" href="#thu">Nhập kết quả mới</a>' : ''}<div class="tabs"><img src="./img/tab-${id}.webp" alt="" width="720" height="124">${TABS.map(([to, label]) => `<button type="button" data-to="${to}" aria-label="${label}" ${to === id ? 'aria-current="page"' : ''}></button>`).join('')}</div>`
      : `<button type="button" class="cta grey" data-to="${from}">Đóng</button>`;
    for (const b of stops.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.to === id));
  }
  for (const box of [phone, stops]) {
    box.addEventListener('click', (e) => {
      const to = (e.target as Element).closest<HTMLElement>('[data-to]')?.dataset.to as ScreenId | undefined;
      if (to) open(to);
    });
  }
  open('today');
}
