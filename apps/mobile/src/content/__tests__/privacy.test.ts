import vi from '@/i18n/vi';

import app from '../../../app.json';
import { PAGES } from '../pages';

const section = (heading: string) => PAGES.privacy.sections.find((s) => s.heading === heading)?.body;

it('the privacy page names the id of a run, and the choice only for runs the runner tied or released (A66)', () => {
  expect(section('Dữ liệu chúng tôi lưu')).toContain(
    'Mỗi buổi chạy còn có mã riêng của Apple Health. Nếu bạn tự ghép hoặc bỏ ghép một buổi chạy, lựa chọn đó cũng được lưu.',
  );
});

it('every list of what is read from Apple Health names the end of a run too (A78)', () => {
  const fs = jest.requireActual('fs'); // the app has no node types
  const plugin: string = fs.readFileSync('modules/health-runs/app.plugin.js', 'utf8');
  const release: string = fs.readFileSync('../../docs/release.md', 'utf8');
  for (const text of [section('Dữ liệu chúng tôi lưu'), vi.appleHealth.consent, plugin, release])
    expect(text).toMatch(/quãng đường, thời gian, giờ bắt đầu, giờ kết thúc(,| và) nhịp tim trung bình/);
});

it('the privacy page says how long each service keeps the data, and promises no equal protection (A2)', () => {
  const text = section('Lưu trong bao lâu');
  for (const fact of ['đến khi bạn xóa tài khoản', 'Sentry giữ báo cáo lỗi tối đa 90 ngày', 'PostHog giữ số liệu thống kê tối đa 7 năm, rồi cần thêm khoảng ba tháng để xóa hết.', 'sau ba ngày', 'điều khoản và chính sách riêng'])
    expect(text).toContain(fact);
  // Publish that only once the agreements with the providers are signed.
  expect(PAGES.privacy.sections.filter(({ body }) => /tương đương|như nhau/.test(body))).toEqual([]);
});

it('the privacy page says where each service stores the data and that it may be processed elsewhere', () => {
  expect(section('Lưu ở đâu')).toContain(
    'Cơ sở dữ liệu nằm trên máy chủ của Supabase tại Sydney, Úc. Nhật ký và dữ liệu kỹ thuật có thể được xử lý ở nơi khác.',
  );
  expect(section('Lưu ở đâu')).not.toContain('sao lưu'); // a dump made by hand lies elsewhere (docs/release.md, Free plan)
  expect(section('Báo lỗi và thống kê')).toContain(
    'Dữ liệu báo lỗi và thống kê được lưu tại Liên minh châu Âu, nhưng có thể được xử lý ở nước khác, kể cả Mỹ.',
  );
});

it('the privacy page names what Sentry gets of the phone and the error (A23)', () => {
  expect(section('Báo lỗi và thống kê')).toMatch(/nội dung lỗi.*phiên bản ứng dụng.*bộ nhớ trống, pin, hướng màn hình, nhiệt độ/);
});

it('the privacy page says what stays on the phone while a plan is made (data/planDraft.ts)', () => {
  expect(section('Lưu ở đâu')).toMatch(/giữ trên điện thoại đến khi bạn lưu giáo án hoặc đăng xuất/);
});

it('the privacy page says that the sign-in and the last sync stay on the phone (auth/supabase.ts, data/healthConnection.ts)', () => {
  expect(section('Lưu ở đâu')).toMatch(/Phiên đăng nhập.*đến khi bạn đăng xuất\. .*lần đồng bộ Apple Health gần nhất/);
});

it('the privacy manifest declares the profile picture that the page names (A111)', () => {
  expect(section('Dữ liệu chúng tôi lưu')).toContain('địa chỉ ảnh đại diện');
  expect(app.expo.ios.privacyManifests.NSPrivacyCollectedDataTypes).toContainEqual({
    NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePhotosorVideos',
    NSPrivacyCollectedDataTypeLinked: true,
    NSPrivacyCollectedDataTypeTracking: false,
    NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
  });
});
