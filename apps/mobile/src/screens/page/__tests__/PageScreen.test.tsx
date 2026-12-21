import { fireEvent, render, screen } from '@testing-library/react-native';
import { openURL } from 'expo-linking';

import { CONTACT } from '@/content/contact';
import { PAGES } from '@/content/pages';

import PageScreen from '../PageScreen';

const mockRouter = { navigate: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) };
let mockName: string;
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => ({ name: mockName }) }));
jest.mock('expo-linking', () => ({ openURL: jest.fn() }));
// jest-expo leaves expoConfig empty; the app gets it from app.json.
jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: jest.requireActual('../../../../app.json').expo } }));
const open = jest.mocked(openURL);

const show = (name: string) => {
  mockName = name;
  return render(<PageScreen />);
};
const EMAIL = 'Gửi email góp ý';

beforeEach(() => jest.clearAllMocks());

it('says a range in words', async () => {
  await show('help');
  expect(screen.getByLabelText(/thường 3 đến 5 phút/)).toHaveTextContent(/thường 3–5 phút/);
});
const { email } = CONTACT;
afterEach(() => {
  CONTACT.email = email;
});

describe('PageScreen', () => {
  // Dates are typed out, not derived: the test must not repeat the formatting it checks.
  it.each([
    ['terms', 'Cập nhật 17/12/2026'],
    ['privacy', 'Cập nhật 21/12/2026'],
  ] as const)('%s shows its title, its own date and headed paragraphs', async (name, date) => {
    await show(name);
    expect(screen.getByRole('header', { name: PAGES[name].title })).toBeOnTheScreen();
    expect(screen.getByText(date)).toBeOnTheScreen();
    for (const { heading, body } of PAGES[name].sections) {
      expect(screen.getByRole('header', { name: heading })).toBeOnTheScreen();
      expect(screen.getByText(body)).toBeOnTheScreen();
    }
  });

  it('the privacy page names the operator, the contact and where the data is', async () => {
    await show('privacy');
    expect(screen.getByText('Nguyen Viet Cuong, paceplanapp@gmail.com')).toBeOnTheScreen();
    expect(screen.getByText(/Supabase tại Sydney, Úc\./)).toBeOnTheScreen();
  });

  it('the privacy page names the sign-in providers, the two services and where their data is', async () => {
    await show('privacy');
    expect(screen.getByText(/Google hoặc Apple/)).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Báo lỗi và thống kê' })).toBeOnTheScreen();
    expect(screen.getByText(/Sentry nhận báo cáo.*PostHog đếm.*Liên minh châu Âu/)).toBeOnTheScreen();
  });

  it('the privacy page says what comes from Apple Health and who does not get it', async () => {
    await show('privacy');
    expect(screen.getByText(/Khi bạn kết nối Apple Health: .*nhịp tim/)).toBeOnTheScreen();
    expect(screen.getByText(/Ngừng đồng bộ bất cứ lúc nào trong Hồ sơ > Apple Health; các buổi chạy đã lưu vẫn còn/)).toBeOnTheScreen();
    expect(screen.getByText(/PostHog đếm.*đồng bộ.*ghép buổi chạy.*Chúng không nhận.*dữ liệu từ Apple Health.*Dữ liệu báo lỗi và thống kê được lưu tại Liên minh châu Âu/)).toBeOnTheScreen();
  });

  it('the method page explains the five paces and what PacePlan decides by itself', async () => {
    await show('method');
    expect(screen.getByRole('header', { name: 'Phương pháp tập' })).toBeOnTheScreen();
    expect(screen.getByText(/^E \(Easy\):.*\nM \(Marathon\):.*\nT \(Threshold\):.*\nI \(Interval\):.*\nR \(Repetition\):/, { normalizer: (text) => text })).toBeOnTheScreen();
    expect(screen.getByRole('header', { name: 'Phần PacePlan tự chọn' })).toBeOnTheScreen();
    expect(screen.getByText(/PacePlan không liên kết với Jack Daniels/)).toBeOnTheScreen();
  });

  it.each(['nope', 'constructor'])('an unknown page (%s) says so and can be closed', async (name) => {
    await show(name);
    expect(screen.getByText('Không tìm thấy trang')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });

  it('"Đóng" goes home when there is nothing to go back to', async () => {
    mockRouter.canGoBack.mockReturnValueOnce(false);
    await show('terms');
    await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
  });

  it('about shows the version and links to the other five pages', async () => {
    await show('about');
    expect(screen.getByText('Phiên bản 1.0.0')).toBeOnTheScreen();
    for (const name of ['terms', 'privacy', 'health', 'help', 'licenses'] as const) {
      await fireEvent.press(screen.getByRole('button', { name: PAGES[name].title }));
      expect(mockRouter.navigate).toHaveBeenLastCalledWith(`/page/${name}`);
    }
  });

  it('the terms link to the health note they ask to read (A65)', async () => {
    await show('terms');
    await fireEvent.press(screen.getByRole('button', { name: PAGES.health.title }));
    expect(mockRouter.navigate).toHaveBeenLastCalledWith('/page/health');
  });

  it('without an email there is no email button', async () => {
    CONTACT.email = null;
    await show('about');
    expect(screen.queryByRole('button', { name: EMAIL })).toBeNull();
  });

  it('with an email the button opens the mail app, on about only', async () => {
    CONTACT.email = 'help@example.com';
    open.mockResolvedValue(true);
    await show('about');
    await fireEvent.press(screen.getByRole('button', { name: EMAIL }));
    expect(open).toHaveBeenCalledWith('mailto:help@example.com');
    expect(screen.queryByText(/help@example.com/)).toBeNull();
    await screen.unmount();
    await show('help');
    expect(screen.queryByRole('button', { name: EMAIL })).toBeNull();
  });

  it('when no mail app opens, the address is shown', async () => {
    CONTACT.email = 'help@example.com';
    open.mockRejectedValue(new Error('no app'));
    await show('about');
    await fireEvent.press(screen.getByRole('button', { name: EMAIL }));
    expect(screen.getByText(/help@example.com/)).toBeOnTheScreen();
  });
});
