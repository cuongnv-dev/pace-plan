# Luật ngoài sách trong plan half — cần owner duyệt

Ngày 2026-12-14. Nguồn: `packages/core/src/rules.ts` (nhãn [CHOSEN] / [OTHER]) và code `plan/hm/*`. So với chương 13 (p299–312) và Fig 4.1 (ch.4).
**Đã thay bằng Plan 2g (owner 2026-12-21):** A5 (3–7 buổi), C2 (bỏ luật 110%), D1 và D5 (các tuần sách nằm trên một đường ngày, tính từ buổi chạy dài cuối). D2: tuần đua của plan 3–4 buổi theo câu hỏi 19 của `2026-12-21-test-question-decisions.md`.

Mỗi dòng: luật app đang dùng, sách nói gì, đề xuất. Cột **Quyết**: owner 2026-12-14 "Theo đề xuất"; A3 và B6 (đề xuất để ngỏ) ghi là Giữ.

## A. Chặn và cảnh báo khi tạo plan

| # | Luật app | Sách | Đề xuất | Quyết |
|---|---|---|---|---|
| A1 | Chặn nếu km/tuần < mức mà chạy dài tuần 23 (25% × 85% đỉnh) vẫn đủ 30 phút E (19 km ở VDOT 30 → 36 km ở VDOT 70), tối thiểu 10 km | Không có mức chặn; ngưỡng vào plan là ≥ 3 ngày/tuần, mục tiêu 48 km (p301) | Giữ (an toàn kỹ thuật: dưới mức này plan rỗng) | Theo đề xuất |
| A2 | Chặn nếu buổi chạy dài đầu (110% chạy dài nhất) < 30 phút E | Không có | Giữ | Theo đề xuất |
| A3 | Cảnh báo < 20 km/tuần, đỉnh < 30 km, chạy dài tối đa < 14 km | Không có | Giữ hoặc bỏ — bạn chọn | Giữ |
| A4 | Cảnh báo < 5 buổi/tuần; plan ≤ 18 tuần không có giai đoạn I chỉ ổn khi ≥ 5 buổi và ≥ 48 km | Có (p300–301) | Đã theo sách | — |
| A5 | Số buổi 3–6/tuần, chạy dài nhất ≥ 5 km | Sách: 5 ngày, tốt nhất 6–7 | Giữ (người dùng chọn) | Theo đề xuất |

## B. Khối lượng

| # | Luật app | Sách | Đề xuất | Quyết |
|---|---|---|---|---|
| B1 | Đỉnh tối đa theo số buổi: 3 → 45, 4 → 65, 5 → 85, **6 → 110 km**. Người đang chạy 120 km bị cắt xuống 110 | "Giữ thói quen nếu đã trên 48 km"; không cần quá 129 km (p301–302) | **Bỏ cắt** cho người đã chạy trên mức này; giữ 129 km | Theo đề xuất |
| B2 | Tăng mỗi bậc tối đa 10% (cùng với +1,6 km/buổi, ≤ 16 km) | Chỉ +1,6 km/buổi, ≤ 16 km (p302) | Bỏ 10% | Theo đề xuất |
| B3 | Tăng cả khi bắt đầu > 80 km/tuần (100 → 109 → 110) | Chỉ tăng nếu bắt đầu ≤ 80 km (p302) | Theo sách: > 80 km giữ nguyên | Theo đề xuất |
| B4 | Tăng ở mọi giai đoạn tới hết giai đoạn II, rồi giữ đỉnh | Tăng sau mỗi 4 tuần ở giai đoạn I và II (p302) | Đã theo sách | — |
| B5 | Tuần 0 (tuần lẻ trước tuần 1) | Không có | Giữ | Theo đề xuất |
| B6 | Tuần 23 = 85% đỉnh | Không ghi số; chỉ có các buổi | Giữ hoặc tính tuần 23 từ các buổi in sẵn + E — bạn chọn | Giữ 85% |
| B7 | Tuần đua ≤ 60% đỉnh (thêm hôm nay) | Không có; sách in sẵn phút từng ngày | **Bỏ** (theo sách) | Theo đề xuất |

## C. Buổi tập

| # | Luật app | Sách | Đề xuất | Quyết |
|---|---|---|---|---|
| C1 | Khởi động và thả lỏng mỗi bên 10 phút E | "Khởi động trước, thả lỏng sau" mỗi Q, không ghi độ dài (p303) | Giữ | Theo đề xuất |
| C2 | Chạy dài ≤ 110% chạy dài nhất 30 ngày qua | Không có ([OTHER] Frandsen 2025) | Giữ | Theo đề xuất |
| C3 | Buổi E không dài hơn buổi chạy dài của tuần | Không có | Giữ | Theo đề xuất |
| C4 | Sàn buổi Q: T 3 km, I 2,4 km, R 1,6 km; dưới sàn → E + strides | Không có (sách có "T ít nhất 6 km" nhưng ≤ 10%) | Giữ | Theo đề xuất |
| C5 | Sàn phần trong buổi kết hợp: T 1,6, I 1, R 0,8 km (thêm hôm nay) | Không có | Với dạng bài in sẵn: chỉ còn áp cho TIR | Theo đề xuất |
| C6 | TET, ET, M, M60 không dài hơn buổi chạy dài thật của tuần (thêm hôm nay) | Không có; ET/TET in 60 phút E | **Bỏ** (theo sách) | Theo đề xuất |
| C7 | Strides 20 giây | p300: 10–15 giây | 15 giây | Theo đề xuất |
| C8 | Nghỉ I = thời gian lặp, làm tròn xuống 30 giây | p306: nghỉ ≤ thời gian lặp; bảng in 3 phút cho 1000 m | Theo bảng | Theo đề xuất |
| C9 | Độ dài lặp theo pace: I 1000 m nếu ≤ 5 phút, không thì 400 m; R 400 m nếu ≤ 2 phút, không thì 200 m | Fig 4.1 (giới hạn 5 phút I, 2 phút R) | Giữ cho ô sách không ghi độ dài; ô ghi độ dài thì theo ô | Theo đề xuất |
| C10 | EMT giữ ≥ 10 phút E khi phải cắt cho vừa giới hạn chạy dài | Không có | Giữ | Theo đề xuất |
| C11 | T liền ≤ 20 phút, dài hơn thì lặp 1600 m nghỉ 1 phút | Fig 4.1, p303 | Đã theo sách | — |

## D. Xếp lịch

| # | Luật app | Sách | Đề xuất | Quyết |
|---|---|---|---|---|
| D1 | Ngày chạy dài do người dùng chọn; tuần 1–21 xếp theo ngày chạy dài, tuần 22–24 theo số ngày trước đua | Sách: chạy dài CN, đua T7 (hoặc CN) | Giữ | Theo đề xuất |
| D2 | Ít hơn 7 ngày: 3 buổi giữ ngày chạy dài + buổi T; 4 buổi dời buổi Q giai đoạn III từ +4 sang +5; tuần đua bỏ ngày E theo thứ tự 6, 5, 3, 1, 2 ngày trước đua | Sách luôn 7 ngày | Giữ (đã duyệt) | Theo đề xuất |
| D3 | Ngày E chọn theo thứ tự nghỉ cố định | Không có | Giữ | Theo đề xuất |
| D4 | Buổi Q sát ngày nặng của tuần khác → đổi thành E | Không có | Giữ | Theo đề xuất |
| D5 | EMT tuần 21 cách L22 ≥ 3 ngày; TIR không sát L22 (thêm hôm nay) | Sách: 7 ngày (CN → CN) | Giữ (chỉ chạy khi ngày chạy dài ép sát) | Theo đề xuất |
| D6 | Co 24 tuần vào 12–26 tuần: dưới 18 tuần bỏ giai đoạn I, rồi II, III, IV lần lượt bớt tuần (II trước), mỗi giai đoạn ≥ 4 tuần; trên 24 tuần giai đoạn I dài thêm | Mỗi giai đoạn II–IV ≥ 4 tuần, có thể co/giãn (p303, 306, 309) | Giữ thứ tự | Theo đề xuất |
| D7 | Tối đa 3 Q/tuần (2 khi 3 buổi) | Bảng in 3 Q | Đã theo sách | — |

## Bổ sung sau khi code (owner 2026-12-14: "Theo sách")

- **D4** áp dụng trừ khi hai tuần liền nhau trong bảng sách: thứ Bảy tuần 9 (T + R) giữ nguyên trước buổi chạy dài tuần 10.
- **D8** (sót ở bản trên) "không R/I ngay trước buổi chạy dài": nay chỉ cho full; plan half theo sách.
- **B7, phần T tuần đua:** giới hạn T ≤ 10% tuần là luật sách (tr.303), app kiểm tra ở mọi buổi, nên tuần đua 41 km chạy 2×1600.

