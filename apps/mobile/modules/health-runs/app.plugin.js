import { withEntitlementsPlist, withInfoPlist } from 'expo/config-plugins';

const READ_REASON = 'PacePlan đọc các buổi chạy của bạn (quãng đường, thời gian, giờ bắt đầu, giờ kết thúc, nhịp tim trung bình) để đối chiếu với giáo án.';
// App Store Connect refuses a HealthKit app without this text, even one that never asks to write.
const WRITE_REASON = 'PacePlan không ghi dữ liệu nào vào Apple Health.';

export default (config) =>
  withInfoPlist(
    withEntitlementsPlist(config, (c) => {
      c.modResults['com.apple.developer.healthkit'] = true;
      return c;
    }),
    (c) => {
      c.modResults.NSHealthShareUsageDescription = READ_REASON;
      c.modResults.NSHealthUpdateUsageDescription = WRITE_REASON;
      return c;
    },
  );
