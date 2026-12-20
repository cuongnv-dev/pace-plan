import type { IsoDate } from '@paceplan/core';

import { CONTACT } from './contact';
import licenses from './licenses.json';

// Texts approved in docs/superpowers/specs/2026-12-17-remaining-m1-screens-design.md, section 8.
export type PageName = 'terms' | 'privacy' | 'health' | 'help' | 'about' | 'licenses';
export type Page = { title: string; updated?: IsoDate; sections: { heading: string; body: string }[]; links?: PageName[] };

const MISSING = '[chưa điền]';
const email = CONTACT.email ?? MISSING;
const operator = CONTACT.operator ?? MISSING;
const serverRegion = CONTACT.serverRegion ?? MISSING;

export const PAGES: Record<PageName, Page> = {
  terms: {
    title: 'Điều khoản sử dụng',
    updated: '2026-12-17',
    sections: [
      {
        heading: 'Ứng dụng làm gì',
        body: 'PacePlan ước tính VDOT từ kết quả chạy của bạn, tính pace tập và tạo giáo án half marathon hoặc marathon, dựa trên phương pháp Jack Daniels. Ứng dụng không liên kết với Jack Daniels hay đơn vị nào sở hữu tên VDOT.',
      },
      {
        heading: 'Chỉ để tham khảo',
        body: 'VDOT, pace và giáo án là ước tính, không thay cho huấn luyện viên hay lời khuyên y tế, và không bảo đảm thành tích.',
      },
      {
        heading: 'Trách nhiệm của bạn',
        body: 'Bạn tự quyết định có tập hay không và tập đến mức nào. Hãy đọc Lưu ý sức khỏe trước khi bắt đầu.',
      },
      {
        heading: 'Tài khoản',
        body: 'Bạn cần đăng nhập để lưu giáo án. Bạn có thể xóa tài khoản bất cứ lúc nào trong Hồ sơ.',
      },
      {
        heading: 'Thay đổi',
        body: 'Khi điều khoản thay đổi, ngày cập nhật ở đầu trang cũng thay đổi.',
      },
      {
        heading: 'Liên hệ',
        body: email,
      },
    ],
  },
  privacy: {
    title: 'Chính sách quyền riêng tư',
    updated: '2026-12-19',
    sections: [
      {
        heading: 'Dữ liệu chúng tôi lưu',
        body: 'Email từ tài khoản Google hoặc Apple bạn dùng để đăng nhập; với Google, cả tên và ảnh đại diện. Với Apple, bạn có thể ẩn email thật. Kết quả chạy bạn nhập, kể cả dấu "Điều kiện xấu (nóng, dốc, gió, ốm)"; VDOT; mục tiêu, thông tin tập luyện và giáo án; thời điểm bạn đồng ý với lưu ý khi tạo giáo án. Tên trong hồ sơ, năm sinh, giới tính, cân nặng và chiều cao chỉ được lưu khi bạn nhập. Khi bạn kết nối Apple Health: quãng đường, thời gian, giờ bắt đầu và nhịp tim trung bình của các buổi chạy trong thời gian của giáo án. Khi bạn đăng nhập, máy chủ cũng lưu địa chỉ IP và thông tin thiết bị của phiên đăng nhập.',
      },
      {
        heading: 'Dùng để làm gì',
        body: 'Để đăng nhập, tính pace, tạo và hiển thị giáo án, đối chiếu buổi chạy với giáo án; báo lỗi và thống kê giúp chúng tôi sửa lỗi và cải thiện ứng dụng. Chúng tôi không bán dữ liệu, không dùng cho quảng cáo.',
      },
      {
        heading: 'Khi chưa đăng nhập',
        body: 'Kết quả bạn nhập chỉ nằm trên điện thoại và mất khi bạn đóng ứng dụng.',
      },
      {
        heading: 'Báo lỗi và thống kê',
        body: 'Khi ứng dụng gặp lỗi, Sentry nhận báo cáo gồm loại máy, phiên bản iOS, ngôn ngữ, múi giờ, vị trí lỗi trong ứng dụng và các yêu cầu mạng ngay trước đó, không kèm nội dung. PostHog đếm số lần mở ứng dụng, lưu giáo án, cập nhật VDOT, đồng bộ và ghép buổi chạy, kèm loại máy, phiên bản iOS và kích thước màn hình. Hai dịch vụ này phân biệt các máy bằng mã riêng của máy hoặc của lần cài đặt, không gắn với tài khoản của bạn; vì vậy dữ liệu này không bị xóa khi bạn xóa tài khoản. Chúng không nhận tên, email, kết quả chạy, chỉ số VDOT, dữ liệu từ Apple Health hay thông tin cá nhân trong hồ sơ của bạn, và được cài đặt để không lưu địa chỉ IP. Dữ liệu báo lỗi và thống kê được lưu tại Liên minh châu Âu.',
      },
      {
        heading: 'Cập nhật ứng dụng',
        body: 'Mỗi lần mở, ứng dụng hỏi Expo xem có bản cập nhật không. Expo nhận và lưu địa chỉ IP, thông tin về phiên bản ứng dụng và bản cập nhật, cùng một mã ngẫu nhiên của lần cài đặt, không gắn với tài khoản của bạn. Nếu ứng dụng bị dừng vì lỗi khi khởi động, Expo cũng nhận nội dung lỗi đó và xóa sau ba ngày. Dữ liệu này có thể được lưu ngoài Liên minh châu Âu.',
      },
      {
        heading: 'Lưu ở đâu',
        body: `Trên máy chủ của Supabase tại ${serverRegion}. Mỗi tài khoản chỉ đọc được dữ liệu của chính mình.`,
      },
      {
        heading: 'Quyền của bạn',
        body: 'Xem và sửa thông tin cá nhân trong Hồ sơ. Ngừng đồng bộ bất cứ lúc nào trong Hồ sơ > Apple Health; các buổi chạy đã lưu vẫn còn trong PacePlan. Xóa tài khoản trong Hồ sơ sẽ xóa dữ liệu khỏi cơ sở dữ liệu ngay. Các yêu cầu khác, hãy gửi email cho chúng tôi.',
      },
      {
        heading: 'Liên hệ',
        body: `${operator}, ${email}`,
      },
    ],
  },
  health: {
    title: 'Lưu ý sức khỏe',
    sections: [
      {
        heading: 'Trước khi bắt đầu',
        body: 'Hãy hỏi bác sĩ nếu bạn có bệnh nền, đang điều trị, đang mang thai, vừa chấn thương hoặc đã lâu không vận động.',
      },
      {
        heading: 'Dừng lại ngay',
        body: 'Nếu thấy đau ngực, khó thở bất thường, chóng mặt hoặc choáng, hãy dừng chạy và tìm trợ giúp y tế.',
      },
      {
        heading: 'Khi bị đau hoặc ốm',
        body: 'Đừng cố chạy cho đủ giáo án. Hãy nghỉ, và đi khám nếu không đỡ.',
      },
      {
        heading: 'Trời nóng',
        body: 'Trên 28°C, chạy theo cảm giác, không theo pace. Nhớ uống đủ nước.',
      },
    ],
  },
  help: {
    title: 'Hướng dẫn và câu hỏi thường gặp',
    sections: [
      {
        heading: 'VDOT là gì?',
        body: 'VDOT là con số ước tính thể lực chạy, tính từ kết quả của bạn. Số càng cao, pace tập càng nhanh.',
      },
      {
        heading: 'E, M, T, I, R là gì?',
        body: 'Năm vùng pace. E là chạy nhẹ, M là pace marathon, T nặng nhưng vẫn kiểm soát được, I là các đoạn nhanh 3–5 phút, R là các đoạn ngắn để luyện tốc độ.',
      },
      {
        heading: 'Vì sao pace không tính theo mục tiêu của tôi?',
        body: 'Pace tính từ thể lực hiện tại, để bạn tập đúng sức.',
      },
      {
        heading: 'Khi nào nên cập nhật VDOT?',
        body: 'Khi có kết quả mới từ một giải hoặc một lần chạy hết sức. VDOT chỉ tăng sau ít nhất 3 tuần, mỗi lần nhiều nhất 2 điểm.',
      },
      {
        heading: 'Vì sao có tuần pace chậm hơn trong tab Pace?',
        body: 'Một số giáo án marathon bắt đầu ở mức thấp hơn rồi tăng dần.',
      },
      {
        heading: 'Tôi bỏ lỡ một buổi thì sao?',
        body: 'Cứ tiếp tục với buổi kế tiếp. Ứng dụng chưa tự điều chỉnh giáo án.',
      },
      {
        heading: 'Tôi đổi mục tiêu hoặc ngày đua được không?',
        body: 'Hãy tạo giáo án mới trong Hồ sơ. Giáo án cũ vẫn được lưu, nhưng hiện chưa xem lại được.',
      },
      {
        heading: 'Ứng dụng có lấy buổi chạy từ đồng hồ không?',
        body: 'Có, qua Apple Health. Kết nối trong Hồ sơ > Apple Health.',
      },
    ],
  },
  about: {
    title: 'Giới thiệu',
    sections: [
      { heading: '', body: "PacePlan giúp bạn chuẩn bị cho half marathon và marathon, dựa trên phương pháp trong sách Daniels' Running Formula của Jack Daniels." },
    ],
    links: ['terms', 'privacy', 'health', 'help', 'licenses'],
  },
  licenses: { title: 'Giấy phép', sections: licenses },
};
