import app from '../../../app.json';
import { PAGES } from '../pages';

const section = (heading: string) => PAGES.privacy.sections.find((s) => s.heading === heading)?.body;

it('the privacy page names the id of a run and the session it is tied to (A66)', () => {
  expect(section('Dữ liệu chúng tôi lưu')).toMatch(/mã riêng của Apple Health và bài tập bạn đã chọn để ghép/);
});

it('the privacy page says what stays on the phone while a plan is made (data/planDraft.ts)', () => {
  expect(section('Lưu ở đâu')).toMatch(/giữ trên điện thoại đến khi bạn lưu giáo án hoặc đăng xuất/);
});

it('the privacy manifest declares the profile picture that the page names (A111)', () => {
  expect(section('Dữ liệu chúng tôi lưu')).toContain('ảnh đại diện');
  expect(app.expo.ios.privacyManifests.NSPrivacyCollectedDataTypes).toContainEqual({
    NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePhotosorVideos',
    NSPrivacyCollectedDataTypeLinked: true,
    NSPrivacyCollectedDataTypeTracking: false,
    NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
  });
});
