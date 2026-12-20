import { withEntitlementsPlist, withInfoPlist } from 'expo/config-plugins';

const READ_REASON = 'PacePlan đọc các buổi chạy của bạn (quãng đường, thời gian, giờ bắt đầu, nhịp tim trung bình) để đối chiếu với giáo án.';

export default (config) =>
  withInfoPlist(
    withEntitlementsPlist(config, (c) => {
      c.modResults['com.apple.developer.healthkit'] = true;
      return c;
    }),
    (c) => {
      c.modResults.NSHealthShareUsageDescription = READ_REASON;
      return c;
    },
  );
