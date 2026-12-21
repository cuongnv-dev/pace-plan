# PacePlan – Quy tắc sinh lịch theo Jack Daniels

Dec 10, 2026 · @Aaron Nguyen

> **Cập nhật 2026-12-14 (đã đối chiếu sách):** sách *Daniels' Running Formula* bản tiếng Việt đã được đọc ở các chương 2, 4, 5, 13, 14. Các quy tắc về pace, khối lượng, buổi chạy dài, giới hạn bài chất lượng và khung plan half/full trong tài liệu này được thay bằng quyết định trong `docs/superpowers/specs/2026-12-14-daniels-book-alignment-design.md` và spec v0.3 mục 7.1–7.3. Khi hai nơi khác nhau, spec thắng. Ảnh chụp và ghi chép sách nằm ở `docs/research/book-notes/` (chỉ trên máy, không đưa lên git vì repo công khai). Plan 2c bổ sung số trang cho phần pace; Plan 2d bổ sung luật chung và plan half theo chương 13 (mục bên dưới).

### Pace theo sách (Plan 2c, 2026-12-14)

- **[DANIELS] Bảng 5.2 (tr.136–138):** pace E/M/T/I/R cho VDOT 30–85. App không chép bảng: pace tính bằng công thức, các hằng số được fit theo bảng (`packages/core/src/rules.ts`), sai số ≤ 2 s/km so với 17 hàng mẫu trong `packages/core/test/fixtures/daniels-table-5-2.json`.
- **[DANIELS] Bảng 5.3:** VDOT 20–29 cho người mới, không có cột E. Vì vậy VDOT tối thiểu của app là 30. VDOT tập của các khối marathon có thể xuống 27: ở đó I và R theo bảng 5.3, sai số ≤ 2 s/km ở VDOT 27, 28, 29 (owner 2026-12-21).
- **[DANIELS] tr.136, luật 6/7/8 giây:** R nhanh hơn I khoảng 6 s mỗi 400 m ở VDOT ~60, 7 s ở ~50, 8 s ở ~40. Bảng thực tế: 7,7 s ở VDOT 30, 8,9 s ở 38, 8,6 s ở 47, rồi giảm còn ~6 s từ VDOT 52 (fit lại trên cả 56 hàng, 2026-12-21).
- **[DANIELS] M ở VDOT thấp:** M của sách chậm hơn pace marathon dự đoán 3–11 s/km ở VDOT 30–40, gần như bằng nhau từ VDOT 46.
- **[DANIELS] Ô trống trong bảng:** I 1000 m chỉ có từ VDOT 37 (một lặp dài quá 5 phút), R 400 m chỉ có từ VDOT 34 (một lặp dài quá 2 phút).
- **[DANIELS] Chương 14 (tr.321, 355, 372), không dùng trong app:** cho người không có VDOT, T = M − 15 s/1600 m, I = T − 6 s/400 m, R = I − 3 s/200 m. App luôn có VDOT nên không cần.

### Luật chung và plan half theo sách (Plan 2d, 2026-12-14)

- **[DANIELS] tr.300–309, 334–335:** plan dài 12–26 tuần. Khối lượng tăng theo bậc, giữ mỗi bậc 4 tuần (tr.85, 302). Không dùng luật 10%, luật ≥ 80% chạy nhẹ, hay bài test giữa plan: sách không có.
- **[DANIELS] Hình 4.1, tr.88, 354 (giới hạn một buổi):** M ≤ 30% tuần nếu tuần < 64 km, từ 64 km thì ≤ min(20%, 29 km), luôn ≤ 110 phút. T ≤ 10% tuần và ≤ 24 km; một đoạn T liền ≤ 20 phút, dài hơn thì chia lặp 1600 m, nghỉ 1 phút cho mỗi 5 phút của lần lặp, tính tròn phút (tr.354, owner 2026-12-21). Các giới hạn này chỉ dùng khi app tự tính cỡ buổi (HM, chu kỳ 5 tuần trừ 3 tuần cuối); buổi in sẵn trong bảng FM thì giữ nguyên mọi đoạn M, T, I, R (owner 2026-12-20): các bảng của sách tự vượt những giới hạn này; sách cũng ghi "khoảng" 20 phút, và chạy T liền với chạy T ngắt quãng có lợi ích khác nhau (tr.91–93). Lặp I ≤ 5 phút (không thì 400 m), lặp R ≤ 2 phút (không thì 200 m).
- **[DANIELS] tr.83:** buổi E ngắn nhất 30 phút. **[CHOSEN]** khởi động và thả lỏng 10 phút E, chỉ cho buổi chất lượng (owner 2026-12-14: buổi E không có).
- **[DANIELS] Chương 13 (tr.300–311, bảng 13.1–13.3):** plan half 24 tuần, bốn giai đoạn 6 tuần. App mã hoá từng tuần thành mã buổi (`HM_WEEKS` trong `rules.ts`), không chép nội dung bài tập. Chạy dài half ≤ min(25% tuần, 120 phút) (tr.303); buổi M ≤ 10% tuần và ≥ 6 km (tr.303); bài H theo thời gian, tổng ≤ thời gian chạy min(10 km, 8% tuần) ở pace 5K (tr.306); bài kết hợp lấy ½ hoặc ⅓ giới hạn mỗi vùng (tr.308); trong app chỉ phần T của buổi E + M + T tuần 21 lấy ½, các bài half trộn T, I, R khác dùng cả giới hạn của mỗi vùng, và các lần lặp giữ độ dài in ở mọi VDOT (owner 2026-12-21).
- **Quyết định của owner khi duyệt Plan 2d:** (2) tuần half kết thúc ở ngày đua; tuần 1–21 xếp theo ngày chạy dài, 3 tuần cuối xếp theo số ngày trước ngày đua. (3) Tuần 23 = 85% đỉnh [CHOSEN], tuần đua theo phút của sách. (4) Bài chạy dài có M dưới mức tối thiểu thành chạy dài thường; bài khác dưới mức sàn thành E + strides. (5) Không dùng "T ≥ 6 km" (tr.303, nghi bản dịch), đến Plan 2g thì dùng cho T lặp lại; sàn T vẫn 3 km [CHOSEN]. (6) Mức 129 km của half chỉ là nhãn: giới hạn theo số buổi/tuần luôn thấp hơn.
- **Co giãn 24 tuần vào 12–26 tuần [CHOSEN thứ tự]:** từ 18 tuần, giai đoạn II–IV giữ 6 tuần, giai đoạn I nhận phần còn lại. Dưới 18 tuần bỏ giai đoạn I, rồi bớt lần lượt II, III, IV (mỗi giai đoạn ≥ 4 tuần, giữ các tuần cuối của nó).
- **Plan 2d-b, dạng bài theo từng ô sách (2026-12-14, đối chiếu ảnh tr.302–311):** mỗi ô của bảng 13.1–13.3 là một mã buổi riêng (ví dụ hiệp R 200/200/400, 1600 T + 4×200 R, H 3 phút/2 phút jog, 1000 m I nghỉ 3 phút, 20 phút T + 6×200 R, TIR 3×5 T + 3×3 I + 3×400 R). Strides 15 giây (tr.300), đặt đúng ngày bảng ghi, nếu ngày đó không chạy thì sang buổi E gần nhất. Khối lượng half: giữ km hiện tại, chỉ tăng +1,6 km/buổi mỗi 4 tuần khi bắt đầu ≤ 80 km (tr.302), tối đa 129 km; bỏ trần theo số buổi và giới hạn 10% của half. **[CHOSEN]** Trước Plan 2g số lượng in sẵn là mức tối đa, giới hạn vùng (T 10%, I 8%, R 5%, T liền 20 phút) cắt bớt; từ Plan 2g chỉ còn cắt khi đỉnh dưới 48 km hoặc tuần không đủ km; buổi có phần T mà không đủ chỗ cho T thì thành E + strides. Bỏ (owner duyệt danh sách luật ngoài sách): tuần đua ≤ 60% đỉnh; TET/ET/M/M60 ≤ buổi chạy dài.
- **Plan 2g, half bám bảng sách theo từng ngày (2026-12-21):** [DANIELS] tuần chạy đúng thứ tự và đúng thứ trong tuần của bảng 13.1–13.3, kể cả khi đua Chủ nhật (tr.311); bài nào bảng ghi sẵn lượng thì chạy đủ khi tuần cao nhất từ 48 km (mốc vào giai đoạn II, tr.300) và tuần đó đủ km; T lặp lại kèm 4×200 R (tuần 8, 11, 17) ít nhất 6 km và ≤ 10% tuần (tr.303); chạy dài giai đoạn I tới 150 phút (tr.301); bỏ luật 110% cho half vì chương 13 không có; được chọn 7 buổi/tuần (tr.301). **[CHOSEN]** tuần không đủ km thì dùng các giới hạn cũ; tuần giao giữa hai giai đoạn quá 3 bài chính thì bài sớm nhất đổi thành chạy nhẹ.
- **Plan 2e-a, plan full 2Q (2026-12-14, đối chiếu ảnh tr.319–334):** [DANIELS] P là tuần dài nhất người chạy thật sự chạy trong plan (tr.320, owner 2026-12-21) và chọn dải; hệ số tuần vẫn nhân với đỉnh bậc thang (chờ owner, spec 7.3). Bảng 14.3 (tr.322–334), 7 dải theo P (≤ 65, 89, 113, 137, 162, 194 km, trên đó dải 7), mỗi dải là số trong `plan/fm/tables.ts` kèm nhãn trang, không chép chữ của sách. 18 tuần gốc; tuần lịch đếm lùi từ ngày đua (tuần 1 gồm ngày đua), tuần sách đếm lùi từ Q1 cuối, là ngày chạy dài cuối cùng cách ngày đua ít nhất 14 ngày (owner 2026-12-21); VDOT tập −2 ở tuần 18–13, −1 ở tuần 12–7, VDOT hiện tại ở tuần 6–1 (tr.321); Q1 ở ngày chạy dài, Q2 sau 3 ngày; strides 6 × 20 giây ở ngày sau Q1 và 6 ngày sau Q1, không có từ tuần 2 (tr.320); tuần đua theo phút của sách, ngày 5 là Q2 của dải. **[CHOSEN]** Ô có nhiều lựa chọn lấy lựa chọn đầu; khoảng phút lấy giá trị trên; thứ tự giữ buổi chạy khi tuần đua ít buổi; nhãn `taper` từ tuần 2; trước Plan 2f vùng tốc độ vượt giới hạn bị cắt bớt từ cuối ô, từ 2026-12-20 giữ nguyên như in. Owner Q-a1: FM giữ km hiện tại khi vượt trần theo số buổi (trần chỉ giới hạn mức tăng), nên dải 5–7 dùng được từ 138 km. Bỏ khỏi code: quy tắc FM v0.2 (pha I–IV theo 24 tuần ưu tiên, tuần hồi phục, nhóm Q theo số buổi, M trong buổi dài 25%/40%).
- **Plan 2e-b, Final 12 tuần (2026-12-14, đối chiếu ảnh tr.371–374):** [DANIELS] bảng 14.9, một dải duy nhất cho mọi P, 12 tuần gốc (tuần 12…2), mỗi tuần 2 Q, VDOT hiện tại cả plan; nhiều hơn 12 tuần thì thêm tuần nền. Số trong `plan/fm/tables.ts` (`TABLE_F12`), tổng buổi in bằng dặm (lưu `mi`, có kiểm tra tổng), chạy dài và đoạn tăng dần in bằng km. **[CHOSEN]** P tuần 12 = 0,9 (sách in 0,8–1,0), P tuần 2 = 0,7 (sách không in); "hoặc" lấy lựa chọn đầu (tuần 11 Q2: khối 4 × 400 m R đi với cả hai lựa chọn, owner 2026-12-21); tuần 9 Q2 dựng từ các đoạn in sẵn (tổng in 23 không khớp, bỏ `mi`); khoảng phút tuần đua lấy giá trị trên.
- **Plan 2e-c, Final 18 tuần và chu kỳ 5 tuần (2026-12-14, đối chiếu ảnh tr.355–368):** [DANIELS] Final 18 theo km (bảng 14.7): một hoặc hai buổi mỗi tuần theo thứ tự in, buổi in trước ở ngày chạy dài, buổi in sau ở ngày chạy dài + 3, nên ở tuần 3 và 8 (theo km), 4, 10 và 12 (theo thời gian) buổi L rơi vào ngày chạy dài + 3 **[CHOSEN 2026-12-21, owner chưa xác nhận]**; km tuần = hệ số in × P (tuần 17 "0,6–0,7" → 0,65 **[CHOSEN]**); khoảng km lấy giá trị trên, chạy dài tối đa 150 phút. Final 18 theo thời gian (bảng 14.8): mức bậc thang chỉ là ngân sách cho các buổi E, km tuần = tổng các buổi (owner 2026-12-15), phút của sách giữ nguyên, không cắt theo trần vùng (D19); M quá 29 km chỉ cảnh báo `mOverCap`. Owner 2026-12-21: hai tuần đủ cuối dùng ngân sách 0,7 và 0,65 như bảng km; buổi M + T bắt đầu ngay ở M (tr.369); 15 phút I là 5 × 3 phút, jog giữa các lần dài bằng lần lặp (tr.369). Chu kỳ 5 tuần (bảng 14.5): ngày chạy dài L, M, L, M, L; + 3 ngày buổi T; + 4 ngày R, R, I, R, I + R; strides 20 giây ở + 1 và + 6, 8 hoặc 6 lần theo từng ngày bảng in (tr.355); cỡ buổi theo giới hạn vùng (sách không in số), P = 1,0, VDOT hiện tại; chu kỳ đếm lùi từ cuối plan (tuần 4 là tuần 5 của chu kỳ), ngày đặt theo tuần sách như 2Q, 3 tuần cuối lấy tuần 3–1 của 2Q theo dải, không strides. **[CHOSEN, owner]** Riêng chu kỳ 5 tuần được phép T và R / I ở hai ngày liền nhau và 3 Q trong tuần M (theo sách, vượt luật FM của app).
- **Plan 2e-d, Basic (2026-12-14, bảng 14.2, tr.315–319):** [DANIELS] buổi A–E theo phút, chạy/đi bộ (zone `W`, 6 km/h **[CHOSEN]**); 3 buổi A, C, E; 4 buổi thêm B; 5–6 buổi A–E (buổi thứ 6 là E 30 phút **[CHOSEN]**). Ngày tính từ ngày chạy dài d: A d+1, B d+2, C d+3, D d+5, E d+6 **[CHOSEN]**; riêng tuần 10 dồn D d+4, E d+5 để có một ngày nghỉ trước L 90 phút của tuần 9 (luật không hai ngày nặng liền nhau). Tuần 9–2: Q1 ở ngày chạy dài, Q2 ở d+3, các ngày khác E 30 phút. Km tuần = tổng các buổi, không bậc thang, không trần vùng (D19); chạy dài chỉ theo luật 110% so với buổi dài nhất trước đó (mọi buổi chạy đều tính), vượt thì cắt và mất phút của sách (owner 2026-12-15); M quá giới hạn chỉ cảnh báo `mOverCap`. Hơn 18 tuần lặp tuần 18–16 (D8). Tuần 13–12 có 3 buổi T (A, C, E) nên Basic cho tối đa 3 Q/tuần (theo sách, như chu kỳ 5 tuần). Buổi thứ 6 (tuần 18–10) lặp lại A khi A có đi bộ (tuần 13–12 lặp B vì A có T), ngược lại E 30 phút **[CHOSEN]**. Tuần 0 (các ngày trước tuần đầu của sách) để trống. Tuần đua: ≤ 4 buổi giữ ngày 5, 7, 3, 1 (không hai buổi liền nhau) **[CHOSEN]**, 5–6 buổi theo thứ tự FM chung (ngày 2 "có thể nghỉ" bị bỏ trước); E tuần đua giữ đúng phút của sách, kể cả khi dài hơn lần chạy dài cuối (owner 2026-12-14, áp dụng cho mọi giáo án FM).

## Cách đọc tài liệu

Mỗi quy tắc được gắn một trong ba nhãn để bạn biết nên tin đến đâu khi code:

- **\[DANIELS\]** Daniels có nói. Ghi kèm chương của *Daniels' Running Formula* (DRF) ấn bản 4 (2021) và nguồn đã đọc. Ấn bản 3 và 4 có cùng các giáo án.
- **\[NGOÀI DANIELS\]** Lấy từ nghiên cứu hoặc tác giả khác, Daniels không nói.
- **SUY LUẬN** Quy tắc mình tự đặt cho app. Có lý do kèm theo, bạn có thể đổi.

**Về số trang:** mình không có sách gốc trong tay. Mọi trích dẫn đến từ bài viết của chính Daniels, trích đoạn của nhà xuất bản và ghi chú của người đọc sách (Goodreads, knowt). Vì vậy mình chỉ ghi số chương. Theo mục lục ấn bản 4, các chương liên quan bắt đầu ở: Ch.4 *Types of Training and Intensities* tr. 49, Ch.5 *VDOT System* tr. 73, Ch.9 *Training Breaks* tr. 135, Ch.10 *Season-Tailored Training* tr. 151. Ch.15 *15K to 30K* (HM) và Ch.16 *Marathon* nằm sau đó. Trước khi phát hành app, nên mở sách đối chiếu lại các con số in đậm.

**Đơn vị:** sách dùng dặm (mile). Tài liệu này quy đổi 1 dặm = 1,6 km, 40 dặm/tuần ≈ 64 km/tuần.

## 1. Phân bổ giai đoạn

Daniels có hẳn một thuật toán cho việc này, nên app có thể code thẳng theo nó. **\[DANIELS\]** Ch.10, Figure 10.2 (ấn bản 4). Daniels mô tả cùng hệ thống này trong bài viết trên Coaches Education (2000).

**Thuật toán "số ưu tiên":** mùa lý tưởng dài 24 tuần, gồm 4 pha × 6 tuần. Mỗi tuần trong 24 tuần mang một số ưu tiên. Có N tuần thì lấy các số 1…N, đếm xem mỗi pha nhận bao nhiêu số. Các pha luôn chạy theo thứ tự I → II → III → IV.

| Pha | Số ưu tiên (Daniels) |
| --- | --- |
| I – Nền tảng / phòng chấn thương | 1, 2, 3, 13, 21, 23 |
| II – Chất lượng sớm | 10, 11, 12, 18, 19, 20 |
| III – Chất lượng chuyển tiếp | 7, 8, 9, 14, 15, 16 |
| IV – Chất lượng cuối | 4, 5, 6, 17, 22, 24 |

Thứ tự ưu tiên rút ra từ bảng: **I > IV > III > II**. Plan ngắn sẽ cắt Pha II trước, rồi đến III. Daniels cho phép gộp 1 tuần lẻ của Pha II vào Pha III nếu một tuần không đáng để đổi kiểu tập.

**Kết quả cho các độ dài plan (tuần):**

| N tuần | Pha I | Pha II | Pha III | Pha IV (gồm taper) | Taper HM (SUY LUẬN) | Taper FM (SUY LUẬN) |
| --- | --- | --- | --- | --- | --- | --- |
| 8 | 3 | 0 | 2 | 3 | 1 | 1 |
| 10 | 3 | 1 → gộp vào III | 4 | 3 | 1 | 2 |
| 12 | 3 | 3 | 3 | 3 | 1 | 2 |
| 14 | 4 | 3 | 4 | 3 | 1 | 2 |
| 16 | 4 | 3 | 6 | 3 | 1 | 2 |
| 18 | 4 | 4 | 6 | 4 | 1 | 2 |
| 20 | 4 | 6 | 6 | 4 | 2 | 3 |

Các cột Pha I–IV là **\[DANIELS\]**, tính đúng theo thuật toán trên. Hai cột taper là **SUY LUẬN**: Daniels không tách taper thành pha riêng, nên app cắt taper ra từ cuối Pha IV.

**Pha I tối thiểu khi km/tuần hiện tại thấp:**

- **\[DANIELS\]** Pha I luôn nhận 3 tuần đầu tiên, vì nếu chỉ có 1 tuần thì Daniels chỉ cho chạy nền. Người có nền tốt có thể "khoanh thêm số" ở Pha I, tức bắt đầu đếm từ số cao hơn. Daniels cũng khuyên 6 tuần đầu của plan marathon chỉ chạy E kèm strides.
- **SUY LUẬN** Nếu km/tuần hiện tại < 50% đỉnh dự kiến (mục 2), lấy thêm tuần từ Pha II sang Pha I cho đến khi Pha I ≥ 4 tuần (HM) hoặc ≥ 6 tuần (FM). Nếu Pha II đã về 0, lấy tiếp từ Pha III và giữ Pha III ≥ 2 tuần.
- **SUY LUẬN** Ngược lại, nếu người dùng đã chạy đều ≥ 4 tuần ở mức ≥ 80% đỉnh, có thể rút Pha I còn 2 tuần, theo đúng ý "khoanh thêm số" của Daniels.

**Nội dung từng pha \[DANIELS\] (Ch.10):**

- I: chỉ E và L, strides 3 ngày/tuần nếu Pha I dài hơn 3 tuần.
- II: R là chính.
- III: I là chính, thêm T. Daniels coi đây là pha nặng nhất.
- IV: T là chính, thêm việc chuyên biệt cho cự ly đua (M với FM), giảm I.

**Khác biệt giữa HM và FM:** Daniels dùng cùng một bảng số ưu tiên cho mọi cự ly. Chỉ nội dung trong pha là khác nhau. Việc chia khác nhau giữa HM và FM ở trên chỉ áp dụng cho phần taper (SUY LUẬN).

## 2. Khối lượng tuần

Daniels tăng khối lượng theo **bậc thang**, không tăng đều từng tuần. Ràng buộc "≤10% mỗi tuần" của bạn không đến từ Daniels, nhưng có thể chạy song song: dùng bước nhỏ hơn trong hai quy tắc.

**Tăng khối lượng:**

- **\[DANIELS\]** Ch.2/Ch.4: giữ cùng một mức km/tuần 3–4 tuần rồi mới tăng. Mỗi lần tăng thêm tối đa 1 dặm (1,6 km) cho mỗi buổi chạy trong tuần, trần 10 dặm (16 km) mỗi lần. Ví dụ: chạy 5 buổi/tuần thì mỗi bậc tăng tối đa 8 km.
- **SUY LUẬN** Công thức cho app: `buoc = min(1,6 × so_buoi, 16, 0,10 × km_tuan_truoc)` km. Tăng một bậc mỗi 3 tuần, vì plan 8–20 tuần quá ngắn để giữ 4 tuần mỗi bậc. Tuần mới lên bậc vẫn thỏa ràng buộc 10%.

**Đỉnh khối lượng:**

- **\[DANIELS\]** Ch.16: Daniels không tính đỉnh theo cự ly. Người chạy tự chọn đỉnh, rồi mỗi tuần trong giáo án được ghi bằng phần trăm đỉnh. Giáo án 2Q có các mức đỉnh 40, 55, 70, 85, 100, 120 và trên 120 dặm/tuần.
- **SUY LUẬN** App tính đỉnh bằng cách chạy bậc thang từ km/tuần hiện tại qua hết Pha I–III, rồi chặn trên:
  - `dinh = min(km_sau_bac_thang, tran_theo_so_buoi)`
  - `tran_theo_so_buoi`: 3 buổi → 45 km, 4 buổi → 65 km, 5 buổi → 85 km, 6 buổi → 110 km. Ngưỡng này để buổi thường không vượt \~75–90 phút.
  - Đỉnh đạt ở 2–3 tuần cuối Pha III và đầu Pha IV.

**Tuần giảm tải:**

- **\[DANIELS\]** Ch.16: tuần nhẹ của Daniels là tuần **bỏ bài chất lượng**, không phải tuần giảm km. Giáo án "4-week cycle" có 3 tuần với 2 bài chất lượng, rồi 1 tuần chỉ chạy E. Trong 2Q, tuần đầu chỉ chạy E ở mức 100% đỉnh.
- **SUY LUẬN** Nên làm như Daniels: cứ mỗi tuần thứ 4 là tuần không có bài chất lượng, km giữ nguyên.
- **Cảnh báo xung đột:** nếu bạn cho tuần giảm tải −20% km, tuần sau quay lại mức cũ sẽ là +25%, vi phạm "≤10% so với tuần trước". Hai cách xử lý:
  1. So 10% với **mức cao nhất của 3 tuần trước**, không phải tuần liền trước.
  2. Theo Daniels: giảm cường độ, không giảm km.

**Taper (giảm tải trước race):**

- **\[DANIELS\]** Giáo án 2Q chỉ có một taper ngắn và nhẹ ở tuần cuối. Daniels không đưa phần trăm cụ thể.
- **\[NGOÀI DANIELS\]** Meta-analysis của Bosquet và cộng sự (2007): taper hiệu quả nhất kéo dài khoảng 2 tuần, giảm 41–60% khối lượng, giữ nguyên cường độ và tần suất.
- **SUY LUẬN** Phần trăm so với tuần đỉnh, không tính chính buổi race:

| Tuần trước race | FM | HM |
| --- | --- | --- |
| −3 (nếu taper 3 tuần) | 85% | — |
| −2 | 75% | 85% (nếu taper 2 tuần) |
| −1 (tuần race) | 50% | 60% |

## 3. Chạy dài (L)

Daniels dùng cùng một giới hạn chạy dài cho mọi cự ly. Ngưỡng phân biệt là khối lượng tuần, không phải HM hay FM. **\[DANIELS\]** Ch.4.

| Km/tuần | Giới hạn một buổi chạy dài |
| --- | --- |
| < 64 km (40 dặm) | ≤ min(30% km/tuần, 150 phút) (owner 2026-12-21) |
| ≥ 64 km | ≤ min(25% km/tuần, 150 phút); riêng giáo án FM có số chạy dài in trong bảng (2Q, chu kỳ 4 tuần, Final 12, Final 18) theo số in và tối đa 150 phút ở mọi mức km, không cắt 25% / 30% / 110% (owner 2026-12-20): bảng của sách cũng vượt 25%, ví dụ 150 phút ở tuần 0,9P (tr.324–327) |

Quy tắc code:

- **SUY LUẬN** Tính `L_max = min(%×km_tuần, 150 phút × pace_E_chậm)`. Lấy pace E chậm nhất trong khoảng E để giới hạn theo thời gian luôn an toàn.
- **SUY LUẬN** Với người chạy chậm, 150 phút có thể chỉ được 20–22 km. Đừng ép chạy dài FM lên 32 km. Đây đúng là chủ ý của Daniels.
- **\[NGOÀI DANIELS\]** Có thể thêm: buổi chạy dài không dài hơn 110% buổi dài nhất trong 6 tuần trước (owner 2026-12-15, trước đó là 30 ngày); không dùng cho chạy dài in sẵn trong bảng FM (owner 2026-12-20). Đây là kết quả nghiên cứu Garmin-RUNSAFE của Frandsen và cộng sự (BJSM 2025) về nguy cơ chấn thương.

**Đoạn M trong chạy dài:**

- **\[DANIELS\]** Ch.16: trong giáo án 2Q, buổi chất lượng thứ nhất (Q1) là buổi chạy dài, thường có đoạn M hoặc T. Ví dụ ở mức 55 dặm/tuần, còn 12 tuần: 2E + 6M + 1E + 6M + 1E (16 dặm).
- **SUY LUẬN** FM: chèn đoạn M từ **Pha III**, tăng dần đến cuối Pha IV, trong giới hạn M ở mục 4. Pha I–II chỉ chạy dài E.
- **SUY LUẬN** HM: Daniels không cho HM dùng M làm bài chính. Chạy dài HM giữ E, từ Pha IV có thể kết bằng 2 × 10′ ở pace T. Tổng T vẫn trong giới hạn T.

## 4. Giới hạn bài chất lượng

Đây là các giới hạn cho **một buổi** tập. Tổng phần chạy nhanh không tính khởi động và thả lỏng. **\[DANIELS\]** Ch.4.

| Vùng | Giới hạn một buổi | Độ dài mỗi lần chạy nhanh | Ghi chú |
| --- | --- | --- | --- |
| M | ≤ min(20% km/tuần, 29 km, 110 phút) | liên tục hoặc 2–3 đoạn | 20% là cho cả tuần |
| T | ≤ 10% km/tuần | tempo liên tục \~20′. Chia nhỏ (cruise interval) được tối đa \~30′ | nghỉ ngắn giữa các lần, \~1′ mỗi 5′ |
| I | ≤ min(8% km/tuần, 10 km) | 3–5 phút | nghỉ jog bằng hoặc ngắn hơn thời gian chạy |
| R | ≤ min(5% km/tuần, 8 km) | ≤ \~2 phút | nghỉ hồi phục hoàn toàn |

Quy tắc cho cả tuần:

- **\[DANIELS\]** Ít nhất 80% khối lượng tuần là chạy dễ, tính cả E và M. Phần còn lại chia cho T, I, R. Ngưỡng này theo một ghi chú của người đọc sách, cần đối chiếu Ch.4.
- **SUY LUẬN** Khi km/tuần thấp, giới hạn theo % có thể ra số quá nhỏ để thành một bài. Ví dụ 30 km/tuần → R ≤ 1,5 km. Đặt mức sàn: T ≥ 3 km, I ≥ 2,4 km, R ≥ 1,6 km. Dưới mức sàn thì bỏ bài đó, thay bằng E + strides.
- **SUY LUẬN** Các giới hạn tính theo km/tuần **của tuần đó**, không theo đỉnh.

## 5. Số buổi chất lượng mỗi tuần

Daniels đặt tối đa **2 buổi chất lượng (Q) mỗi tuần**, kể cả với người chạy khối lượng cao. Pha I không có Q. **\[DANIELS\]** Ch.10 và Ch.16 (giáo án 2Q). Daniels không chia số Q theo số buổi/tuần, nên bảng dưới là SUY LUẬN dựa trên mức trần 2Q.

| Buổi/tuần | Pha I | Pha II | Pha III | Pha IV | Tuần taper |
| --- | --- | --- | --- | --- | --- |
| 3 | 0 (E + strides) | 1 | 1 | 1 + chạy dài E | 1 ngắn |
| 4 | 0 | 1 | 2 (1 có thể là chạy dài có T/M) | 2 | 1 ngắn |
| 5 | 0 | 2 | 2 | 2 | 1–2 ngắn |
| 6 | 0 | 2 | 2 | 2 | 1–2 ngắn |

Với FM từ Pha III, buổi chạy dài có đoạn M được **tính là một trong hai Q**, đúng như Q1 trong 2Q. Với 3 buổi/tuần, nếu chạy dài đã có M thì không thêm Q khác.

**Vùng chính của Q theo pha \[DANIELS\] (Ch.10):** Pha II là R, Pha III là I + T, Pha IV là T, thêm M với FM.

**Xếp lịch (SUY LUẬN):**

- Giữa hai Q, và giữa Q với chạy dài, có ít nhất 1 ngày E hoặc nghỉ.
- Q2 đặt cách chạy dài 2–3 ngày. Ví dụ chạy dài Chủ nhật thì Q2 vào thứ 4 hoặc thứ 5.
- Với 3 buổi/tuần, xếp: chạy dài, nghỉ 1–2 ngày, Q, nghỉ 1 ngày, E.
- Không đặt R hoặc I vào ngày liền trước chạy dài.

## 6. Test hoặc giải giữa plan

- **\[DANIELS\]** Ch.10: một mùa thường có vài giải rải trong ba pha đầu. Pha IV dành cho race chính. Khi sắp có race quan trọng, tuần đó chỉ giữ 1 Q, đặt khoảng 4 ngày trước race, và race thay cho Q còn lại.
- **\[DANIELS\]** Ch.15: sau race, chạy **1 ngày E cho mỗi 3 km đã đua** rồi mới quay lại bài chất lượng. 5K → 2 ngày, 10K → 3 ngày, HM → 7 ngày.

Phần còn lại là **SUY LUẬN**:

| Mục tiêu | Cự ly test | Tuần đặt test |
| --- | --- | --- |
| HM | 5K hoặc 10K | tuần cuối Pha II, hoặc giữa Pha III nếu Pha II = 0 |
| FM, plan ≥ 14 tuần | HM (ưu tiên) hoặc 10K | giữa Pha III, còn ≥ 6 tuần tới race |
| FM, plan < 14 tuần | 10K | cuối Pha III |

- Công thức vị trí: `tuan_test = round(N × 0,5)`, chặn trong khoảng \[4, N − 5\].
- Tuần có test: giữ km tuần ở khoảng 80–85% tuần trước. Bỏ Q2, chỉ để 1 Q nhẹ cách test 3–4 ngày. Chạy dài của tuần đó dời sang hôm sau hoặc bỏ.
- Sau test, áp dụng quy tắc 1 ngày E mỗi 3 km, rồi cập nhật VDOT theo mục 7.

## 7. Cập nhật VDOT

Daniels có hai quy tắc rõ ràng. Trường hợp VDOT giảm sau race thì Daniels không nói, phần xử lý bên dưới là suy luận.

- **\[DANIELS\]** Không có race mà tập vẫn tốt, không quá sức: tăng **1 điểm VDOT khoảng mỗi 4–6 tuần, không nhanh hơn**. Nguồn: Daniels trả lời hỏi đáp trên VDOT O2.
- **\[DANIELS\]** Ch.10: không đổi tốc độ tập thường xuyên hơn mỗi 3–4 tuần. Luôn dùng thành tích gần đây, không dùng thành tích tốt nhất mùa trước.
- **\[DANIELS\]** Ch.9 có bảng giảm VDOT theo số ngày nghỉ. Nghỉ ≤ 5 ngày thì không đổi. Nghỉ 2 tuần thì nhân 0,973, hoặc 0,986 nếu có tập bổ trợ. Bảng đầy đủ nằm trong sách, cần nhập nguyên bảng vào app.

Quy tắc cho app (**SUY LUẬN**, dựa trên các ý trên):

| Tình huống | Xử lý |
| --- | --- |
| Race/test cho VDOT cao hơn | Dùng VDOT mới, tối đa +2 điểm mỗi lần. Phải cách lần đổi trước ≥ 3 tuần. |
| Không có race, đã 4–6 tuần, hoàn thành ≥ 90% buổi, không báo mệt | Gợi ý +1 điểm. Người dùng bấm xác nhận mới áp dụng. |
| VDOT thấp hơn, điều kiện xấu (nóng > 20°C, dốc, gió, ốm) | Hiệu chỉnh nhiệt trước. Nếu vẫn thấp thì bỏ qua kết quả, giữ VDOT cũ. |
| VDOT thấp hơn ≤ 1 điểm, điều kiện bình thường | Giữ VDOT cũ, coi là dao động. |
| VDOT thấp hơn > 1 điểm, điều kiện bình thường | Hạ về VDOT mới. Đúng nguyên tắc Daniels: tập theo thể lực hiện tại. Hỏi người dùng có nghỉ tập hay ốm không để áp bảng Ch.9. |
| Bỏ lỡ > 5 ngày liên tiếp | Áp bảng giảm VDOT của Ch.9, không cần test. |

## 8. Ngưỡng cảnh báo mục tiêu

Daniels không đưa ngưỡng "mục tiêu không thực tế". Toàn bộ mục này là **SUY LUẬN**, neo vào tốc độ tăng +1 VDOT mỗi 4–6 tuần của Daniels.

Tính `gap = VDOT_mục_tiêu − VDOT_hiện_tại`, với `VDOT_mục_tiêu` suy từ thời gian mục tiêu bằng Daniels–Gilbert.

| Điều kiện | Nhãn trong app |
| --- | --- |
| gap ≤ 0 | Thực tế, có thể thận trọng quá |
| 0 < gap ≤ N / 6 | Khả thi |
| N / 6 < gap ≤ N / 4 | Tham vọng, cần mọi thứ suôn sẻ |
| gap > N / 4 | Không thực tế, đề xuất mục tiêu = thời gian ở `VDOT_hiện_tại + N/6` |

Ví dụ N = 16 tuần: gap ≤ 2,7 là khả thi, 2,7–4 là tham vọng, trên 4 là không thực tế.

- Người mới chạy (VDOT < 40 hoặc tập < 1 năm) tiến bộ nhanh hơn. Có thể nới ngưỡng × 1,5.
- Với FM: nếu người dùng chưa từng chạy FM, hoặc đỉnh km/tuần < 60, thêm cảnh báo: VDOT từ race ngắn thường dự đoán FM quá lạc quan.

## 9. Điều kiện tối thiểu

Daniels không đưa mức tối thiểu km/tuần hay số tuần để chạy HM/FM. **SUY LUẬN** dưới đây suy ra từ giới hạn chạy dài (≤ 30% km/tuần) và bước tăng bậc thang ở mục 2.

| Cự ly | Chặn (không tạo plan) | Cảnh báo (vẫn tạo plan) |
| --- | --- | --- |
| HM | km/tuần < 10 | km/tuần < 20, hoặc đỉnh tính được < 30 km, hoặc chạy dài tối đa < 14 km |
| FM | km/tuần < 20, hoặc N < 12 khi km/tuần < 40 | km/tuần < 40, hoặc đỉnh < 50 km, hoặc chạy dài tối đa < 26 km, hoặc chỉ 3 buổi/tuần |

Lý do: với giới hạn 30%, muốn chạy dài 26 km cần khoảng 85 km/tuần. Người dưới mức đó vẫn chạy FM được, nhưng app nên nói rõ đây là mục tiêu "hoàn thành", không phải "đua thành tích".

## 10. Tuần đầu lẻ (bắt đầu giữa tuần)

- **\[DANIELS\]** Ch.10: nếu chỉ có 1 tuần, Daniels chỉ cho chạy nền (E). Mọi mùa đều mở bằng Pha I.
- **SUY LUẬN** Còn < 4 ngày đến Thứ Hai: gọi là **tuần 0**. Tuần này chỉ chạy E, thêm strides nếu đã qua 2 ngày E. Không có Q, không có chạy dài. Km = `km_hiện_tại × số_ngày_còn / 7`. Tuần 0 không tính vào N và không tính vào phân bổ pha.
- **SUY LUẬN** Còn ≥ 4 ngày: tính là tuần 1 của Pha I. Vì Pha I vốn không có Q, chỉ cần rút chạy dài về ≤ mức chạy dài gần nhất của người dùng.
- **SUY LUẬN** Ngày race phải rơi đúng ngày cuối của tuần N. App tính ngược từ ngày race, phần thừa ở đầu sẽ thành tuần 0.

## 11. Đánh giá buổi tập đã chạy

Daniels không đưa dung sai giây/km nào. Các ngưỡng dưới đây là **SUY LUẬN**, neo vào định nghĩa từng vùng của Daniels (**\[DANIELS\]** Ch.4): E và L là cùng một cường độ dễ, khoảng 65–79% HRmax. T là "comfortably hard", I nhằm chạm VO2max với mỗi lần chạy nhanh 3–5 phút.

**Điều kiện dữ liệu (SUY LUẬN):** pace trung bình cả buổi chỉ dùng được cho buổi liên tục: E, L, M, tempo T. Buổi I, R và cruise interval có nghỉ jog, nên pace trung bình bị kéo chậm, không phản ánh gì. Nếu app không đọc được từng lap hoặc đoạn, chỉ chấm các buổi này theo % hoàn thành.

**Lệch pace** = `pace_thực − pace_đích` (giây/km). Số âm là nhanh hơn đích. Với E, so với hai đầu của khoảng E.

| Vùng | Đúng | Nhanh quá | Chậm quá |
| --- | --- | --- | --- |
| E / L | trong khoảng E, hoặc chậm hơn đầu chậm ≤ 30 s | nhanh hơn đầu nhanh của E > 5 s | chậm hơn đầu chậm > 30 s (chỉ ghi nhận, không phạt) |
| M | −5 … +8 s | < −5 s | > +8 s |
| T | −3 … +5 s | < −3 s | > +5 s |
| I (theo lap) | −3 … +3 s | < −3 s | > +3 s |
| R (theo lap) | −2 … +3 s | < −2 s | > +3 s |

Trời nóng (> 24°C) hoặc đường dốc: nới đầu "chậm quá" thêm 2–4% pace cho E, M, T trước khi chấm.

**Hoàn thành (SUY LUẬN),** so với km được giao:

- ≥ 90%: hoàn thành.
- 70–89%: hoàn thành một phần.
- < 70%: chưa hoàn thành.
- Buổi chất lượng: phần chạy nhanh đạt < 80% thì tính là "bỏ bài chất lượng" ở mục 13, dù tổng km đủ.

**Daniels nói gì về chạy E và chạy dài quá nhanh:**

- **\[DANIELS\]** Ch.4: E và L được định nghĩa là cùng cường độ dễ (59–74% VO2max, 65–79% HRmax). Lợi ích chính của E, như tăng sức co bóp của tim, đã đạt được ở cường độ thấp.
- **\[DANIELS\]** Ch.4: Daniels viết rằng tim đạt lực co bóp tối đa mỗi nhịp ở khoảng 60% HRmax, nên chạy E nhanh hơn không thêm lợi ích đó. Từ đây suy ra (SUY LUẬN): ngày E chạy nhanh chỉ thêm mệt và biến thành ngày chất lượng thứ ba trong tuần.
- **SUY LUẬN** Cảnh báo trong app: E hoặc L "nhanh quá" ≥ 2 lần trong 7 ngày thì nhắc "chạy dễ nhanh hơn mức Daniels giao không thêm lợi ích, chỉ thêm mệt cho bài chất lượng". Chạy dài có đoạn M thì chấm riêng từng đoạn.

## 12. Dùng nhịp tim (HR trung bình)

Nên dùng HR, nhưng chỉ làm **tín hiệu phụ để cảnh báo**, không dùng để chấm "đúng/sai". Pace từ VDOT vẫn là chuẩn chính.

- **\[DANIELS\]** Ch.4 có tỷ lệ HRmax cho từng vùng: E 65–79%, M 80–90%, T 88–92%, I 98–100%. R không dùng HR.
- **\[NGOÀI DANIELS\]** Nếu không có HRmax đo thật, công thức Tanaka (2001) `HRmax ≈ 208 − 0,7 × tuổi` sai số khoảng ±10 nhịp. Sai số này đủ lớn để chấm nhầm một người.

Quy tắc cho app (**SUY LUẬN**):

1. **Ước HRmax theo thứ tự ưu tiên:** người dùng nhập HRmax đo được → HR cao nhất app từng ghi nhận trong một race 5K–10K, cộng 3–5 nhịp → Tanaka. Gắn nhãn độ tin cậy cao, vừa hoặc thấp tương ứng.
2. **Chỉ cảnh báo khi lệch rõ:** E hoặc L có HR trung bình > 82% HRmax ước tính (vượt trần 79% của Daniels thêm một khoảng đệm). Độ tin cậy thấp thì nâng ngưỡng lên 85%.
3. **Không dùng HR trung bình cho I và R,** vì HR trễ so với tốc độ và bị nghỉ jog kéo xuống.
4. **Ưu tiên so với chính người đó:** lưu HR trung bình của buổi E ở cùng một khoảng pace. Nếu HR cao hơn trung bình 4 tuần ≥ 7 nhịp, ở ≥ 2 buổi E liên tiếp, nhiệt độ tương đương, thì gắn cờ "mệt tích lũy hoặc sắp ốm". Cờ này đưa vào mục 13.
5. **Ngược lại:** HR ở cùng pace E giảm ≥ 5 nhịp trong 4–6 tuần là dấu hiệu thể lực tăng, cũng đưa vào mục 13.
6. **Nóng ẩm** làm HR tăng 5–10 nhịp ở cùng pace. Có dữ liệu thời tiết thì trừ trước khi so.

## 13. Đánh giá độ khả thi của plan trong lúc tập

- **\[DANIELS\]** Trả lời hỏi đáp: nếu tăng khối lượng mà thấy mệt hoặc căng thẳng hơn, thì không phải lúc tiếp tục tăng. Tăng VDOT không race chỉ khi tập tốt, không quá sức, mỗi 4–6 tuần.
- **\[DANIELS\]** Ch.9: nghỉ > 5 ngày thì giảm VDOT theo bảng (xem mục 7).

Phần còn lại là **SUY LUẬN**. Tính trên **cửa sổ 3 tuần gần nhất**, bỏ qua tuần 0.

| Tín hiệu | Ngưỡng | Hành động của app |
| --- | --- | --- |
| Tỷ lệ buổi hoàn thành | < 80% | Nhắc nhẹ. Giữ km tuần sau bằng tuần này, không lên bậc. |
| Tỷ lệ buổi hoàn thành | < 65%, hoặc < 80% hai cửa sổ liền | **"Mục tiêu có thể không đạt"**. Đề xuất hạ mục tiêu hoặc tính lại plan. |
| Bài chất lượng bị bỏ hoặc không đạt | ≥ 2 trong 3 tuần, hoặc ≥ 30% số Q của pha | "Mục tiêu có thể không đạt" + đề xuất **test lại VDOT**. |
| Q "chậm quá" (mục 11) | 2 buổi Q liên tiếp, cùng vùng | Đề xuất test lại VDOT. Có thể VDOT đang đặt quá cao. |
| Người dùng báo "khó" ở buổi E | ≥ 3 lần trong 14 ngày | Hỏi giấc ngủ, ốm, nóng. Giảm 10–20% km 1 tuần. Nếu vẫn khó thì test lại VDOT. |
| Báo "khó" + cờ HR cao (mục 12) | cùng lúc | Ưu tiên nghỉ hoặc chỉ chạy E 3–5 ngày trước khi kết luận về VDOT. |
| Q "nhanh quá" + báo "dễ" + HR ổn định | ≥ 3 buổi Q trong 3–4 tuần | Đề xuất test, vì VDOT có thể đã tăng. Không tự nâng pace. |
| Nghỉ liên tiếp | > 5 ngày | Áp bảng Ch.9, tính lại pace, đẩy bài chất lượng lùi 1 tuần. |

Thêm hai nguyên tắc chung:

- Mỗi cảnh báo hiện tối đa 1 lần mỗi 7 ngày để không gây nhiễu.
- Không đề xuất test lại nếu lần đổi VDOT gần nhất cách chưa đến 3 tuần (Ch.10), trừ khi nghỉ > 5 ngày.

## Những chỗ Daniels không nói rõ – để bạn tự quyết

1. **Quy tắc 10%/tuần so với bậc thang 3–4 tuần.** Daniels không dùng quy tắc 10%. Cần chọn: so 10% với tuần liền trước hay với mức cao nhất của 3 tuần trước (xem mục 2).
2. **Tuần giảm tải:** giảm km hay chỉ bỏ bài chất lượng (cách của Daniels).
3. **Độ dài taper và phần trăm giảm** cho từng cự ly.
4. **Công thức đỉnh km/tuần** và trần theo số buổi/tuần. Daniels để người chạy tự chọn đỉnh.
5. **Số buổi chất lượng khi chỉ chạy 3–4 buổi/tuần.** Daniels chỉ nói tối đa 2.
6. **Vị trí, cự ly test và cách giảm tải tuần test.** Daniels chỉ nói có vài race trong Pha I–III và quy tắc hồi phục 1 ngày E mỗi 3 km.
7. **Xử lý khi VDOT mới thấp hơn,** và có giới hạn mức tăng khi race cho VDOT cao hơn nhiều không.
8. **Ngưỡng "mục tiêu không thực tế"** (mục 8).
9. **Mức chặn và cảnh báo tối thiểu** cho HM/FM (mục 9).
10. **Xử lý tuần lẻ ở đầu plan** (mục 10).
11. **Mức sàn của bài chất lượng** khi km/tuần thấp khiến giới hạn % quá nhỏ.
12. **Hiệu chỉnh nhiệt cho VDOT từ race nóng.** Ch.6 của Daniels nói về môi trường, nhưng không có công thức để code.

Ngoài ra có 3 con số nên đối chiếu lại trong sách trước khi phát hành:

- Giới hạn M: 110 phút / 18 dặm. Một ghi chú về ấn bản cũ ghi 90 phút / 16 dặm.
- Giới hạn T khi chia nhỏ: 30 phút.
- Ngưỡng ≥80% khối lượng là chạy dễ.

Riêng các mục 11–13 bổ sung, Daniels không nói gì về:

- dung sai giây/km giữa pace thực và pace đích;
- ngưỡng % cự ly để coi là hoàn thành;
- cách ước HRmax khi không đo được;
- ngưỡng tỷ lệ hoàn thành hoặc cảm nhận "khó" để cảnh báo.

Tất cả ngưỡng ở các mục này là SUY LUẬN, nên cho phép chỉnh trong cấu hình app.

## Nguồn

**Đã mở và đọc:**

- Jack Daniels, [bài viết về lập kế hoạch mùa và hệ số ưu tiên tuần](https://coacheseducation.com/endur/jack-daniels-dec-00.php), Coaches Education, 2000. Cùng hệ thống với Figure 10.2 ở Ch.10, ấn bản 4.
- [Ask Dr. Jack Daniels – hỏi đáp](https://news.vdoto2.com/2018/06/ask-dr-jack-daniels-crowdsourced-edition/), VDOT O2: tăng VDOT mỗi 4–6 tuần, 6 tuần E đầu plan marathon.
- [Trích đoạn DRF ấn bản 4 – Alien Training](https://us.humankinetics.com/blogs/excerpt/sample-running-program-from-daniels-running-formula), Human Kinetics (Ch.15): 1 ngày E mỗi 3 km đã đua.
- [Ghi chú tổng hợp DRF ấn bản 4](https://test.knowt.com/note/c9a27c0b-2f67-49ce-8736-e000492dbdae/Daniels-Running-Formula--Comprehensive), knowt (Ch.4): các giới hạn L, M, T, I.
- [Phân tích giáo án 2Q](https://runningwithrock.com/marathon-training-plan-jd-2q/), Running with Rock: các mức đỉnh, cấu trúc Q1/Q2, taper ngắn.

**Chỉ đọc qua trích đoạn tìm kiếm, cần đối chiếu thêm:**

- [Goodreads – highlight DRF](https://www.goodreads.com/notes/57293990-daniels-running-formula/1412810-hilmi?page=3): T ≤ 10%, R ≤ min(8 km, 5%), L ≤ 30% khi dưới 40 dặm/tuần, giữ km 4 tuần.
- [Reading DRF – Chapter 10](https://cdbaca.github.io/ssg/reading-daniels-running-formula-chapter-10.html): thứ tự ưu tiên pha I, IV, II, III.
- [knowt – DRF phần 3 và 4](https://test.knowt.com/note/33c1c1ab-57b8-4102-a3b6-e8c28a830b98/part-4-Jack-Daniels-Running-Formula---): giáo án 4-week cycle, không đổi tốc độ quá mỗi 3–4 tuần.
- [STACK](https://www.stack.com/?p=299744) và [Team RunRun](https://teamrunrun.com/how-to-increase-your-running-mileage/): +1 dặm mỗi buổi, trần 10 dặm, giữ 3–4 tuần.
- [VDOT O2 – bảng giảm VDOT khi nghỉ](https://news.vdoto2.com/?p=1285), trích Ch.9.

**Cho mục 11–13 (chỉ đọc qua trích đoạn tìm kiếm):**

- [Goodreads – highlight DRF về %HRmax](https://www.goodreads.com/notes/57293990-daniels-running-formula/1412810-hilmi?page=2): E 65–79%, M 80–89% HRmax.
- [Coach Ray – bảng cường độ Daniels](https://www.coachray.nz/2023/05/03/jack-daniels-running-intensity/): E/L, M, T 88–92%, I 98–100% HRmax.
- [Reading DRF – Chapter 4](https://cdbaca.github.io/ssg/reading-daniels-running-formula-chapter-4.html): lực co bóp tim tối đa ở \~60% HRmax.

Công thức HRmax của Tanaka và cộng sự (*J Am Coll Cardiol* 2001) là kiến thức chung, chưa mở bài gốc lần này.

**Ngoài Daniels:** Bosquet và cộng sự, *Med Sci Sports Exerc* 2007, meta-analysis về taper. Frandsen và cộng sự, *Br J Sports Med* 2025, nghiên cứu Garmin-RUNSAFE. Cả hai lấy từ nghiên cứu trước đó, chưa mở lại bài gốc trong lần này.
