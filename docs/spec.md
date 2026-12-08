# PacePlan: Product Spec (v0.1)

Cập nhật: 08/12/2026

## 1. Tổng quan

PacePlan là app iPhone giúp người chạy nghiệp dư chuẩn bị giải Half Marathon (HM) hoặc Full Marathon (FM) theo phương pháp của Jack Daniels. Người dùng nhập một thành tích gần đây, app tính chỉ số thể lực VDOT, đưa ra pace cho 5 vùng tập E/M/T/I/R, sinh lịch tập theo ngày thi, và cho ghi lại từng buổi tập. Khi thể lực tăng, pace tự cập nhật theo.

## 2. Vấn đề

- Giáo án online miễn phí không biết thể lực hiện tại của người tập, nên pace trong giáo án thường quá nhanh hoặc quá chậm.
- Người muốn tập theo Daniels phải tự tra bảng VDOT, tự chép pace vào lịch, và hiếm khi cập nhật lại khi đã khá lên. Kết quả là tập sai cường độ: chạy E quá nhanh, T quá chậm.

## 3. Người dùng

**Người dùng chính:** người chạy nghiệp dư tự tập, không có HLV, không dùng app trả phí, có giải HM hoặc FM trong vài tháng tới, dùng iPhone.

**Không nhắm tới ở v0.1:**
- Người chưa chạy được 5K liên tục.
- Người đã có HLV riêng.

## 4. Mục tiêu v0.1

- Người dùng mới đi hết luồng chính và có lịch tập trong dưới 3 phút.
- Pace tính ra lệch không quá 2 giây/km so với máy tính VDOT công khai.
- Phát hành beta qua TestFlight cho 5–10 người dùng thật.

**Không làm ở v0.1:** đồng bộ đồng hồ hay Strava, tính năng xã hội, trả phí, Android.

## 5. Luồng chính

1. **Đăng nhập** bằng email (magic link) hoặc Google. Không dùng mật khẩu.
2. **Nhập thành tích:** cự ly (5K, 10K, HM, FM hoặc tự nhập) và thời gian. Thành tích phải trong vòng 6 tuần gần đây.
3. **Xem VDOT và pace 5 vùng:** E, M, T, I, R, hiển thị theo min/km và km/h, mỗi vùng có một câu giải thích dùng để làm gì.
4. **Tạo lịch tập:** nhập cự ly mục tiêu (HM hoặc FM), ngày thi (8–20 tuần tới), thời gian mục tiêu, số buổi mỗi tuần (3–6), ngày chạy dài, km/tuần hiện tại. App sinh lịch theo tuần; mỗi buổi có loại, cự ly hoặc thời gian, và pace đích.
5. **Ghi buổi tập:** đánh dấu hoàn thành, nhập cự ly, thời gian, cảm nhận (dễ, vừa, khó), ghi chú.
6. **Cập nhật VDOT:** khi nhập thành tích mới (giải hoặc bài test), app đề xuất VDOT mới; người dùng xác nhận thì pace các buổi chưa tập tự đổi.

## 6. Màn hình

| Màn hình | Nội dung | Ghi chú |
| --- | --- | --- |
| Hôm nay | Buổi tập hôm nay, pace đích, nút ghi lại | Màn hình mở app |
| Lịch | Lịch theo tuần, tỷ lệ hoàn thành mỗi tuần | Chưa có kéo thả đổi ngày |
| Pace | VDOT hiện tại, bảng 5 vùng (min/km và km/h cho máy chạy bộ), lịch sử VDOT | Máy tính VDOT dùng được khi chưa đăng nhập |
| Hồ sơ | Mục tiêu, số buổi/tuần, đơn vị km, xoá tài khoản | Xoá tài khoản là yêu cầu bắt buộc của App Store |

## 7. Quy tắc nghiệp vụ

### 7.1 Tính VDOT

Dùng công thức Daniels–Gilbert, v là vận tốc (m/phút), t là thời gian (phút):

```
VO2      = -4.60 + 0.182258 * v + 0.000104 * v^2
%VO2max  = 0.8 + 0.1894393 * e^(-0.012778 * t) + 0.2989558 * e^(-0.1932605 * t)
VDOT     = VO2 / %VO2max
```

- Phải đối chiếu công thức với nguồn công khai trước khi code.
- Bộ test: 10–15 thành tích (5K, 10K, HM, FM) lấy kết quả từ máy tính VDOT công khai, cộng một bộ pace mẫu ở VDOT ~52. Sai lệch tối đa 2 giây/km.
- Trong app ghi rõ VDOT và pace là số ước tính.

### 7.2 Sinh lịch tập

- Chia giai đoạn theo Daniels: nền, chất lượng sớm, chuyển tiếp, chất lượng cuối, giảm tải trước giải.
- Dùng bộ mẫu buổi tập tự viết, không chép bảng hay plan trong sách.
- Chỉ dùng 5 vùng E/M/T/I/R, tối đa một buổi mỗi ngày.
- Có một giải hoặc bài test giữa plan để cập nhật VDOT.
- Km/tuần không tăng quá 10% so với tuần trước.

### 7.3 An toàn và pháp lý

- Hiển thị câu miễn trừ trách nhiệm trước khi tạo lịch.
- Chặn tạo lịch nếu người dùng chưa chạy được 5K.
- Không dùng tên hay logo "VDOT" làm thương hiệu; trong app ghi "dựa trên phương pháp của Jack Daniels".

## 8. Kỹ thuật

- **App:** Expo (React Native, TypeScript, Expo Router).
- **Backend:** Supabase (Postgres, Auth, Row Level Security). Mỗi người dùng chỉ đọc và ghi dữ liệu của mình.
- **Lõi tính toán:** `packages/core`, TypeScript thuần, không phụ thuộc UI hay Supabase. Chứa tính VDOT, pace và sinh lịch. Viết test trước.
- **Phát hành:** EAS Build, TestFlight. Dự phòng: Expo web nếu Apple duyệt chậm.
- **Theo dõi:** Sentry cho lỗi, PostHog cho sự kiện.

## 9. Mốc phát triển

| Ngày | Việc |
| --- | --- |
| 08–09/12 | Repo, CLAUDE.md, Expo, lint, type-check, CI, project Supabase |
| 10–12/12 | Fixture kiểm tra; `core` tính VDOT và pace; màn Pace và máy tính VDOT |
| 13/12 | Thiết kế bộ sinh lịch, schema, RLS |
| 15/12 | Migration, RLS, đăng nhập; mua tài khoản Apple Developer |
| 16–17/12 | Bộ sinh lịch, luồng tạo lịch, màn Lịch và Hôm nay |
| 18/12 | Ghi buổi tập, cập nhật VDOT, xoá tài khoản, miễn trừ trách nhiệm |
| 19–20/12 | EAS build, TestFlight nội bộ, dùng thử với lịch thật, README |
| 22/12 | Nộp TestFlight cho người ngoài, trang giới thiệu, Expo web dự phòng |
| 23/12 | Sentry, PostHog, dashboard |
| 24/12 | Mời 5–10 người dùng beta |

Nếu trễ: rút màn Lịch thành một danh sách đơn giản, không giảm độ chính xác của pace.

## 10. Đo lường (tuần đầu beta)

| Chỉ số | Cách đo | Mục tiêu |
| --- | --- | --- |
| Kích hoạt | Số người được mời đã tạo xong lịch | ≥ 8/10 |
| Bám lịch | Tỷ lệ buổi đã lên lịch được ghi lại | ≥ 60% |
| Quay lại | Số người mở app ít nhất 3 ngày khác nhau | ≥ 5 người |
| Tin pace | Trả lời "có" cho câu "pace app đưa ra có hợp lý với bạn không" | ≥ 80% |
| Lỗi nghiêm trọng | Crash hoặc pace sai so với máy tính VDOT | 0 lỗi pace sai |

Sự kiện PostHog: `plan_created`, `run_logged`, `app_opened`, `vdot_updated`.

Sau tuần đầu: phỏng vấn 15 phút với 3–5 người dùng về việc họ có thay giáo án đang dùng bằng app không và điều gì khiến họ dừng.

## 11. Để sau (backlog)

| Mục | Lý do chưa làm | Điều kiện xem lại |
| --- | --- | --- |
| Đồng bộ Strava | OAuth, webhook, khớp hoạt động với buổi tập; tốn 3–5 ngày | Người dùng bỏ app vì phải nhập tay |
| Đẩy bài tập lên Garmin, COROS | Cần duyệt chương trình đối tác, mất nhiều tuần | Có người dùng giữ lại qua 4 tuần |
| Tự điều chỉnh lịch khi bỏ buổi | Nhiều trường hợp, dễ sai | Có dữ liệu ghi buổi tập thật |
| Chỉnh pace theo nhiệt độ, độ ẩm | Cần công thức riêng | Ứng viên đầu tiên cho điểm khác biệt |
| Nhóm, bảng xếp hạng, HLV giao bài | Là một sản phẩm khác | Biết cộng đồng muốn tập chung hay riêng |
| AI coach giải thích buổi tập | Cần lõi tính toán đúng trước | v0.2 |
| Trả phí, thông báo đẩy, offline đầy đủ, đa ngôn ngữ, Android | Chưa cần để kiểm chứng | Sau beta |

## 12. Rủi ro

| Rủi ro | Cách xử lý |
| --- | --- |
| V.O2 (The Run SMART Project) đã làm đúng việc này và có đồng bộ đồng hồ | Khác biệt ở tiếng Việt, miễn phí, hợp khí hậu và lịch giải ở Việt Nam |
| Pace lệch so với bảng quen thuộc làm người dùng mất tin tưởng | Test với sai lệch tối đa 2 giây/km, ghi rõ là số ước tính |
| Nhập tay làm người dùng bỏ app | Theo dõi chỉ số bám lịch; nếu thấp thì làm Strava ở v0.2 |
| Apple duyệt chậm dịp lễ 23–27/12 | Mua tài khoản 15/12, nộp beta 22/12, có Expo web dự phòng |
| Lịch sai gây chấn thương | Giới hạn tăng 10% km/tuần, miễn trừ trách nhiệm, chặn người chưa chạy được 5K |
| Phạm vi phình to | Mọi thứ ngoài 6 bước luồng chính vào backlog |

## 13. Câu hỏi còn mở

- [ ] Vì sao người chạy bỏ giáo án online giữa chừng (quá nặng, không hợp lịch, chấn thương, chán)? Hỏi 3–5 người trước 12/12.
