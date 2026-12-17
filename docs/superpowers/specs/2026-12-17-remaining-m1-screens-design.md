# Design: the remaining M1 screens (Plan 3b)

**Status (2026-12-17):** Approved by the owner. Plan: `docs/superpowers/plans/2026-12-17-plan-3b-remaining-screens.md`. The product spec `docs/spec.md` carries the changes of section 9.

Labels: **Owner** = the owner said it. **Proposal** = our call, approved with this document.

## 1. Intent

- **Owner:** the app will not let the runner log runs by hand. Runs come in through sync only, in the next MVP. Plan 3b finishes the other work and screens of the first version.
- **Owner:** Profile shows the personal data and lets the runner edit it. Static screens (terms, warnings and others that similar apps have) are added. They are inside the app and share one reading screen.
- **Our reading of why:** typing runs in is tedious, so runners stop (spec 2), and synced data is real data without effort.

## 2. Goals, non-goals, anti-goals

**Goals**
- A runner updates their VDOT from a new race result and sees its history.
- A runner sees and edits their personal data, starts a new plan, signs out, and deletes their account.
- The terms, the privacy policy, the health note, help and app information can be read in the app, signed in or not.

**Non-goals** (next MVP, with sync): any log form, a runs list, "done" marks, completion %, the chart of km run, session evaluation. Also out: a 5K time-trial guide (owner 2026-12-17), settings for notifications, language or units, app rating, a web version of the texts (needed for the App Store, part of Plan 4).

**Anti-goals**
- A pace that changes without the runner confirming it.
- Two copies of the same text (the form rules for personal fields).
- A text that promises something the app does not do.

## 3. Constraints

- No schema or RLS change. `results`, `vdot_history`, `profiles` and the `delete-account` function exist. `run_logs` stays in the database, unused until sync.
- CLAUDE.md "UI code structure", `docs/design-system/pace-plan/UI-RULES.md`, and the pre-delivery checklist apply to every screen. All strings are Vietnamese. No new npm dependency without asking the owner.
- Thresholds live in `packages/core/src/rules.ts`; the app never computes paces or training rules itself.
- App Store: a privacy policy link inside the app and a working support contact are required.

## 4. Approaches considered (static texts)

| Approach | Trade-off |
| --- | --- |
| **1. In the app, one shared reading screen (picked by the owner)** | Works offline and looks like the app; a text change needs an app update |
| 2. Web pages opened from the app | Editable at any time; needs a site now, a connection, and leaves the app's look |
| 3. Legal on the web, help in the app | Legal text easy to change; two systems to build and keep |

## 5. Pace tab and VDOT update

**Pace tab.** Without a saved VDOT: the calculator, as today. With one: the current VDOT and the date it was applied, the five-zone table, the VDOT history (VDOT, date, the result it came from) and a pinned "Nhập kết quả mới". The signed-out screen only gains one link below the form: "Giới thiệu".

**New result screen.** The existing result form, a checkbox "Điều kiện xấu (nóng, dốc, gió, ốm)" and "Tính". Core then decides, from spec 7.5:

| Case | What the runner sees | Choice |
| --- | --- | --- |
| Higher, 3 weeks or more since the last change | "VDOT 50,0 → 51,3" and the new paces; at most +2, said when it is cut | "Cập nhật VDOT" / "Giữ VDOT cũ" |
| Higher, less than 3 weeks | The date from which it can go up | "Đóng" |
| Lower by more than 1 | "VDOT 50,0 → 47,5", the new paces, "Gần đây bạn có bị ốm hoặc nghỉ tập không?" | "Cập nhật VDOT" / "Giữ VDOT cũ" |
| Lower by 1 or less, or the same | Paces stay | "Đóng" |
| Lower, bad conditions ticked | The result does not count | "Đóng" |
| Too old | Asks for a newer result | "Đóng" |

Every case also shows the VDOT and the paces of the result itself, labelled as an estimate, so a signed-in runner can still use the screen as a calculator (our call). VDOT is compared at one decimal. Editing a field removes the proposal. Nothing is saved before "Cập nhật VDOT". A retry after a failed save adds no second result.

**Proposals inside these rules:**
- P1. The first VDOT counts as a change: a higher one waits 3 weeks after it. A lower one never waits.
- P2. "Too old" = more than 12 weeks, or not run after the result behind the current VDOT. Otherwise an old personal best would raise the paces. **Owner 2026-12-17:** a result whose raise was cut at +2 cannot be used again after 3 weeks; the next raise needs a new result.
- P3. Only a result that changes the VDOT is saved. This narrows decision D3a of Plan 2b ("every race result entered").
- P4. The illness question is one line of text. The answer has no effect until the Ch.9 table (M2), so none is stored.

**Correcting a wrong result (owner 2026-12-17).** The newest entry of the VDOT history has "Sửa"; older entries do not. It opens the form filled with that result. The rules run again as if the wrong entry had never been made: from the entry before it, on the day the wrong one was applied.
- The runner sees "VDOT 38,0 → 50,4" and the paces, then confirms. The entry is replaced and keeps its applied date; no second entry is added.
- When the corrected result would not have changed the VDOT, the entry is removed after confirming and the VDOT before it comes back.
- The first entry has nothing before it: it takes the corrected result's VDOT directly.
- The plan's sessions and km do not change, only the paces. A runner whose first VDOT was wrong can create a new plan in Profile.

**From the plan (proposal P5).** The spec took race results from a logged session. Instead, the detail of race day, and of a session marked "Có thể thay bằng một giải chạy", has the button "Nhập kết quả" from that day on. It opens the new-result screen with the session's date; race day also selects HM or FM.

**Paces after an update (proposal P6).** Today and later sessions use the new VDOT. Past sessions keep the paces they had: a session uses the latest VDOT applied on or before its date (local day), or the first one if there is none. This replaces D4f of Plan 3a, which needed logged runs. Weeks that train below the current VDOT move by the same amount: `VDOT used + (week VDOT − VDOT the plan was made with)`.

## 6. Profile tab

A fourth tab, "Hồ sơ", last.

```
Hồ sơ
┌ Minh · Nam · 1990           Sửa >┐
│ 65 kg · 172 cm                   │
└──────────────────────────────────┘
MỤC TIÊU
  Half marathon · 20/04/2027 · 1:45:00
  4 buổi mỗi tuần
  Tạo giáo án mới                  >
TRỢ GIÚP
  Hướng dẫn và câu hỏi thường gặp  >
  Lưu ý sức khỏe                   >
  Giới thiệu                       >
PHÁP LÝ
  Điều khoản sử dụng               >
  Chính sách quyền riêng tư        >
TÀI KHOẢN
  Đăng xuất
  Xóa tài khoản
```

- **Personal data.** Empty fields are left out of the card; with none it says "Thêm thông tin cá nhân". "Sửa" opens a form with the five fields, their bounds and their errors exactly as in create-plan (one shared piece of code). Every field may be emptied. "Lưu" saves and goes back. The create-plan step keeps its optional fields, pre-filled.
- **Goal.** Without a plan: "Chưa có giáo án". "Tạo giáo án mới" with an active plan first asks: "Giáo án hiện tại sẽ được lưu trữ khi bạn lưu giáo án mới." It opens the existing flow.
- **Sign out** acts at once; nothing is lost.
- **Delete account** opens a confirmation screen: "Tài khoản, giáo án, kết quả và hồ sơ của bạn sẽ bị xóa vĩnh viễn. Không thể khôi phục." Buttons "Xóa vĩnh viễn" and "Giữ tài khoản". On success the app shows the signed-out calculator; on failure the runner stays signed in and can try again.

## 7. Reading screen and its pages

One screen shows a page: a title, an optional "Cập nhật" date, then headed paragraphs, and a pinned "Đóng". All page texts live in one file, separate from the short UI strings. Every page opens signed in or signed out; an unknown page says so.

| Page | Reached from |
| --- | --- |
| Điều khoản sử dụng, Chính sách quyền riêng tư | Profile, and links on the sign-in screen |
| Lưu ý sức khỏe | Profile, and a link beside the disclaimer when a plan is saved |
| Hướng dẫn và câu hỏi thường gặp | Profile |
| Giới thiệu | Profile, and the signed-out calculator. It links to the other pages, so everything can be reached without an account (our call). It also shows the app version, "Gửi email góp ý" (opens the mail app) and a link to the licenses |
| Giấy phép | Giới thiệu. The Bai Jamjuree font license and the licenses of the app's direct dependencies, generated by a script, not typed by hand |

The sign-in screen says: "Khi tiếp tục, bạn đồng ý với Điều khoản sử dụng và Chính sách quyền riêng tư." Both names are links.

## 8. Page texts

These are drafts, not legal advice. Someone who knows Vietnamese data law should read the terms and the privacy policy before release. `[…]` marks a fact to fill in. Plan 3b may merge with the operator name and the server region still open; Plan 4 does not release until every `[…]` is filled (our call). The privacy text names Google only: Plan 2b Task 6 adds Apple to it.

### Điều khoản sử dụng
- **Ứng dụng làm gì:** PacePlan ước tính VDOT từ kết quả chạy của bạn, tính pace tập và tạo giáo án half marathon hoặc marathon, dựa trên phương pháp Jack Daniels. Ứng dụng không liên kết với Jack Daniels hay đơn vị nào sở hữu tên VDOT.
- **Chỉ để tham khảo:** VDOT, pace và giáo án là ước tính, không thay cho huấn luyện viên hay lời khuyên y tế, và không bảo đảm thành tích.
- **Trách nhiệm của bạn:** Bạn tự quyết định có tập hay không và tập đến mức nào. Hãy đọc Lưu ý sức khỏe trước khi bắt đầu.
- **Tài khoản:** Bạn cần đăng nhập để lưu giáo án. Bạn có thể xóa tài khoản bất cứ lúc nào trong Hồ sơ.
- **Thay đổi:** Khi điều khoản thay đổi, ngày cập nhật ở đầu trang cũng thay đổi.
- **Liên hệ:** [email hỗ trợ]

### Chính sách quyền riêng tư
- **Dữ liệu chúng tôi lưu:** Email, tên và ảnh đại diện từ tài khoản Google bạn dùng để đăng nhập; kết quả chạy bạn nhập, kể cả dấu "Điều kiện xấu (nóng, dốc, gió, ốm)"; VDOT; mục tiêu, thông tin tập luyện và giáo án; thời điểm bạn đồng ý với lưu ý khi tạo giáo án. Tên trong hồ sơ, năm sinh, giới tính, cân nặng và chiều cao chỉ được lưu khi bạn nhập.
- **Dùng để làm gì:** Để đăng nhập, tính pace, tạo và hiển thị giáo án. Chúng tôi không bán dữ liệu, không dùng cho quảng cáo.
- **Khi chưa đăng nhập:** Kết quả bạn nhập chỉ nằm trên điện thoại và mất khi bạn đóng ứng dụng.
- **Lưu ở đâu:** Trên máy chủ của Supabase tại [khu vực máy chủ]. Mỗi tài khoản chỉ đọc được dữ liệu của chính mình.
- **Quyền của bạn:** Xem và sửa thông tin cá nhân trong Hồ sơ. Xóa tài khoản trong Hồ sơ sẽ xóa dữ liệu khỏi cơ sở dữ liệu ngay. Các yêu cầu khác, hãy gửi email cho chúng tôi.
- **Liên hệ:** [tên người hoặc đơn vị vận hành], [email hỗ trợ]

### Lưu ý sức khỏe
- **Trước khi bắt đầu:** Hãy hỏi bác sĩ nếu bạn có bệnh nền, đang điều trị, đang mang thai, vừa chấn thương hoặc đã lâu không vận động.
- **Dừng lại ngay:** Nếu thấy đau ngực, khó thở bất thường, chóng mặt hoặc choáng, hãy dừng chạy và tìm trợ giúp y tế.
- **Khi bị đau hoặc ốm:** Đừng cố chạy cho đủ giáo án. Hãy nghỉ, và đi khám nếu không đỡ.
- **Trời nóng:** Trên 28°C, chạy theo cảm giác, không theo pace. Nhớ uống đủ nước.

### Hướng dẫn và câu hỏi thường gặp
- **VDOT là gì?** Một con số ước tính thể lực chạy từ kết quả của bạn. Số càng cao, pace tập càng nhanh.
- **E, M, T, I, R là gì?** Năm vùng pace. E là chạy nhẹ, M là pace marathon, T nặng nhưng vẫn kiểm soát được, I là các đoạn nhanh 3–5 phút, R là các đoạn ngắn để luyện tốc độ.
- **Vì sao pace không tính theo mục tiêu của tôi?** Pace tính từ thể lực hiện tại, để bạn tập đúng sức.
- **Khi nào nên cập nhật VDOT?** Khi có kết quả mới từ một giải hoặc một lần chạy hết sức. VDOT chỉ tăng sau ít nhất 3 tuần, mỗi lần nhiều nhất 2 điểm.
- **Vì sao có tuần pace chậm hơn VDOT hiện tại?** Một số giáo án marathon bắt đầu ở mức thấp hơn rồi tăng dần.
- **Tôi bỏ lỡ một buổi thì sao?** Cứ tiếp tục với buổi kế tiếp. Ứng dụng chưa tự điều chỉnh giáo án.
- **Tôi đổi mục tiêu hoặc ngày đua được không?** Hãy tạo giáo án mới trong Hồ sơ. Giáo án cũ vẫn được lưu, nhưng hiện chưa xem lại được.
- **Ứng dụng có lấy buổi chạy từ đồng hồ không?** Chưa. Tính năng đồng bộ sẽ có ở bản sau.

### Giới thiệu
- PacePlan giúp bạn chuẩn bị cho half marathon và marathon, dựa trên phương pháp trong sách Daniels' Running Formula của Jack Daniels.

## 9. Product spec changes

- Section 5: remove step 5 (logging) from M1; step 6 takes its result from the Pace tab or from a plan session (P5); the M1 title no longer says "manual logging"; M2 starts with sync.
- Section 6: Today has no log button; Plan has no completion %; Pace and Profile as above; add the reading pages.
- 7.2: no 5K time-trial guide for an old or missing result. The existing warning, which asks for a newer result, stays.
- 7.5 gets P1, P2, P6 and the correction rule. 7.6 becomes "Runs come from sync only", its free-run and matching rules kept as input for the sync design.
- Section 8: no manual logging and no fallback. Section 14: the two rows about manual logging; a runner without Apple Health has no way to add runs.
- Section 12: adherence is measured after sync, not in the first beta; `run_logged` is dropped.
- Section 13: the personal-data row leaves the backlog.
- **Open for the sync design:** spec 7.7–7.9 use the runner's feel (easy / ok / hard) and "bad conditions", which Apple Health does not give. `run_logs.feel` is required in the database.

## 10. Still open

The support email, the operator name and the server region. Until the email is filled in, "Gửi email góp ý" is hidden and Plan 4 does not release.

## 11. Left to the builder

File layout within the house rules, test cases, task split, and the script's form for the licenses page.
