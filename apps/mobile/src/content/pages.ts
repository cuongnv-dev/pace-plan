import type { IsoDate } from '@paceplan/core';

import { CONTACT } from './contact';
import licenses from './licenses.json';

// Texts approved in docs/superpowers/specs/2026-12-17-remaining-m1-screens-design.md, section 8; `method` by the owner on 2026-12-21.
export type PageName = 'terms' | 'privacy' | 'health' | 'help' | 'method' | 'about' | 'licenses';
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
    links: ['health'],
  },
  privacy: {
    title: 'Chính sách quyền riêng tư',
    updated: '2026-12-21',
    sections: [
      {
        heading: 'Dữ liệu chúng tôi lưu',
        body: 'Email từ tài khoản Google hoặc Apple bạn dùng để đăng nhập; với Google, cả tên và địa chỉ ảnh đại diện. Với Apple, bạn có thể ẩn email thật. Kết quả chạy bạn nhập, kể cả dấu "Điều kiện xấu (nóng, dốc, gió, ốm)"; VDOT; mục tiêu, thông tin tập luyện và giáo án; thời điểm bạn đồng ý với lưu ý khi tạo giáo án. Tên trong hồ sơ, năm sinh, giới tính, cân nặng và chiều cao chỉ được lưu khi bạn nhập. Khi bạn kết nối Apple Health: quãng đường, thời gian, giờ bắt đầu, giờ kết thúc và nhịp tim trung bình của các buổi chạy trong thời gian của giáo án. Mỗi buổi chạy còn có mã riêng của Apple Health. Nếu bạn tự ghép hoặc bỏ ghép một buổi chạy, lựa chọn đó cũng được lưu. Khi bạn đăng nhập, máy chủ cũng lưu địa chỉ IP và thông tin thiết bị của phiên đăng nhập.',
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
        body: 'Khi ứng dụng gặp lỗi, Sentry nhận báo cáo gồm nội dung lỗi, vị trí lỗi trong ứng dụng, phiên bản ứng dụng, loại máy, phiên bản iOS, ngôn ngữ, múi giờ, tình trạng máy (bộ nhớ trống, pin, hướng màn hình, nhiệt độ) và địa chỉ các yêu cầu mạng ngay trước đó, không kèm dữ liệu được gửi hay nhận. PostHog đếm số lần mở ứng dụng, lưu giáo án, cập nhật VDOT, đồng bộ và ghép buổi chạy, kèm loại máy, phiên bản iOS và kích thước màn hình. Hai dịch vụ này phân biệt các máy bằng mã riêng của máy hoặc của lần cài đặt, không gắn với tài khoản của bạn; vì vậy dữ liệu này không bị xóa khi bạn xóa tài khoản. Chúng không nhận tên, email, kết quả chạy, chỉ số VDOT, dữ liệu từ Apple Health hay thông tin cá nhân trong hồ sơ của bạn, và được cài đặt để không lưu địa chỉ IP. Dữ liệu báo lỗi và thống kê được lưu tại Liên minh châu Âu, nhưng có thể được xử lý ở nước khác, kể cả Mỹ.',
      },
      {
        heading: 'Cập nhật ứng dụng',
        body: 'Khi mở và khi quay lại sau ít nhất một giờ, ứng dụng hỏi Expo xem có bản cập nhật không. Expo nhận và lưu địa chỉ IP, thông tin về phiên bản ứng dụng và bản cập nhật, cùng một mã ngẫu nhiên của lần cài đặt, không gắn với tài khoản của bạn. Nếu ứng dụng bị dừng vì lỗi khi khởi động, Expo cũng nhận nội dung lỗi đó và xóa sau ba ngày. Dữ liệu này có thể được lưu ngoài Liên minh châu Âu.',
      },
      {
        heading: 'Lưu ở đâu',
        body: `Cơ sở dữ liệu và bản sao lưu (nếu có) nằm trên máy chủ của Supabase tại ${serverRegion}. Nhật ký và dữ liệu kỹ thuật có thể được xử lý ở nơi khác. Mỗi tài khoản chỉ đọc được dữ liệu của chính mình. Khi bạn đang tạo giáo án, mục tiêu, thông tin tập luyện, VDOT và kết quả chạy vừa nhập còn được giữ trên điện thoại đến khi bạn lưu giáo án hoặc đăng xuất. Phiên đăng nhập được giữ trên điện thoại đến khi bạn đăng xuất. Thông tin về lần đồng bộ Apple Health gần nhất được giữ trên điện thoại cả sau khi đăng xuất, đến khi bạn xóa tài khoản trên điện thoại đó.`,
      },
      // Sources: the providers' own documents, read on 2026-12-21; the longest time of their standard plans.
      {
        heading: 'Lưu trong bao lâu',
        body: [
          'Dữ liệu trong tài khoản được lưu đến khi bạn xóa tài khoản, kể cả các giáo án cũ đã được thay. Khi bạn xóa tài khoản, dữ liệu bị xóa khỏi cơ sở dữ liệu ngay. Nếu có bản sao lưu, dữ liệu còn trong đó tối đa 30 ngày. Nhật ký máy chủ được giữ tối đa 90 ngày.',
          'Sentry giữ báo cáo lỗi tối đa 90 ngày, rồi xóa bản sao lưu trong 14 ngày tiếp theo.',
          'PostHog giữ số liệu thống kê tối đa 7 năm, rồi cần thêm tối đa khoảng ba tháng để xóa hết.',
          'Expo xóa nội dung lỗi khi khởi động sau ba ngày. Expo không công bố số ngày giữ địa chỉ IP và mã của lần cài đặt, chỉ cho biết không giữ lâu hơn mức cần thiết.',
          'Supabase, Sentry, PostHog và Expo xử lý dữ liệu theo điều khoản và chính sách riêng mà họ công bố.',
        ].join('\n'),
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
        body: 'Năm vùng pace. E là chạy nhẹ, M là pace marathon, T nặng nhưng vẫn kiểm soát được, I là các đoạn nhanh, thường 3–5 phút, R là các đoạn ngắn để luyện tốc độ.',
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
        heading: 'Vì sao có tuần trong giáo án pace chậm hơn so với tab Pace?',
        body: 'Một số giáo án marathon bắt đầu ở mức thấp hơn rồi tăng dần.',
      },
      {
        heading: 'Tôi bỏ lỡ một bài tập thì sao?',
        body: 'Cứ tiếp tục với bài tiếp theo. Ứng dụng chưa tự điều chỉnh giáo án.',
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
  // Checked against the book: p81–85, 88, 90, 92, 96, 98, 105, 300–311, 314–321, 336. In our own words, never the book's text.
  method: {
    title: 'Phương pháp tập',
    sections: [
      {
        heading: 'Jack Daniels',
        body: "Huấn luyện viên chạy bộ và tiến sĩ người Mỹ, sinh năm 1933, mất năm 2025. Ông giành huy chương Olympic đồng đội năm 1956 và 1960 ở môn năm môn phối hợp hiện đại, rồi huấn luyện chạy bộ nhiều năm. Cuốn sách nổi tiếng nhất của ông là Daniels' Running Formula.",
      },
      {
        heading: 'Tập đúng sức, đúng mục đích',
        body: 'Trước khi chạy, hãy biết bài đó để làm gì. Với bài T và I, chạy nhanh hơn pace được giao không giúp bài tập hiệu quả hơn. Pace tính từ kết quả chạy gần đây, không phải từ mục tiêu. Giáo án "Hai buổi chính mỗi tuần" và "Chu kỳ 4 tuần" bắt đầu với pace chậm hơn một chút rồi tăng dần. Khi có kết quả tốt hơn, nhập vào ứng dụng để cập nhật pace.',
      },
      {
        heading: 'Năm loại pace',
        body: [
          'E (Easy): xây nền, giúp cơ thể chịu tập tốt hơn và tim khỏe hơn.',
          'M (Marathon): làm quen với tốc độ ngày đua marathon, thêm tự tin và tập uống nước khi chạy.',
          'T (Threshold): giúp bạn giữ tốc độ khá nhanh được lâu hơn.',
          'I (Interval): nâng khả năng dùng oxy tối đa của cơ thể.',
          'R (Repetition): tăng tốc độ và giúp chạy đỡ tốn sức. Nghỉ đủ giữa các lần để giữ dáng chạy.',
        ].join('\n'),
      },
      {
        heading: 'Các giai đoạn của giáo án',
        body: 'Giáo án half marathon đủ dài bắt đầu bằng chạy nhẹ. Sau đó là bài R và T, rồi bài I thay cho R. Những tuần cuối chủ yếu là T và M. Giáo án marathon có sáu kiểu, tùy số km và kinh nghiệm của bạn. Gần ngày đua, khối lượng giảm dần.',
      },
      {
        heading: 'Những bài rất dài',
        body: 'Phần lớn giáo án marathon giữ nguyên độ dài các bài chính trong sách, nên có tuần bài giữa tuần dài hơn cả bài chạy dài. Bài chạy dài chỉ có E không quá 2 giờ 30 phút. Với half marathon là 2 giờ, kể từ khi hết giai đoạn chạy nhẹ.',
      },
      {
        heading: 'Phần PacePlan tự chọn',
        body: 'Sách mô tả từng giáo án hợp với ai. Các mốc cụ thể để gợi ý giáo án, và lúc nào cảnh báo mục tiêu quá cao, phần lớn do PacePlan đặt ra.',
      },
      {
        heading: 'Đọc thêm',
        body: "Daniels' Running Formula, Jack Daniels, ấn bản 4. PacePlan không liên kết với Jack Daniels hay đơn vị nào sở hữu tên VDOT.",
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
