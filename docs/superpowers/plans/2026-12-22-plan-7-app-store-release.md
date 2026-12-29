# Plan 7: Public App Store release (1.0.0)

**Status:** approved by the owner 2026-12-22, with D1–D6 as proposed.

**Goal:** PacePlan 1.0.0 is on the App Store in Vietnam, free.

**Owner, 2026-12-22:** the flow was tested on a real iPhone and works; release to the App Store now, without waiting for the external TestFlight beta.

## Where we are

- Build 5 (commit `4fe3874`, 2026-12-21) is the newest production build. `apps/mobile` has not changed since; core got only `goalGaps`, for the website.
- 2026-12-22 on `develop`: all tests, typecheck and lint pass. E2E was not run for this plan.
- Privacy, terms and health pages are public at `https://cuongnv-dev.github.io/pace-plan/`.
- iPhone only (no `supportsTablet`), so no iPad screenshots. Export compliance is answered in `app.json`.

## Decisions

| # | Question | Decision |
| --- | --- | --- |
| D1 | Legal reading of terms and privacy (gate of Plan 4) | Dropped by the owner 2026-12-22: no longer a gate for the release |
| D2 | "VDOT" and Jack Daniels' book. Guideline 5.2.1 forbids protected third-party material without permission; the app shows VDOT on many screens and plans follow the book's printed sessions | Keep the app as it is with its "not affiliated" text, and keep both names out of the store name, subtitle, keywords, description and screenshots' captions. This lowers the risk, it does not remove it: Apple or the rights holder can still object. Only permission or a legal opinion settles it |
| D3 | Supabase plan (Plan 4, D7 said paid before a public launch) | Stay on Free for the release, upgrade when there are many users (owner 2026-12-22). **Changed 2026-12-28:** the owner took Supabase's $75 credit and moved to Pro (`docs/release.md`, "Pro plan") |
| D4 | Countries | Vietnam only: the app is in Vietnamese. More countries later is a setting |
| D5 | Release after approval | Manual, so the owner picks the moment |
| D6 | Apple account deletion: the Apple sheet is cancelled, or Apple's server fails | Cancelled: nothing is deleted, the runner stays signed in. Apple fails: delete the account anyway and report the failure, because the deletion promise comes first |

## Task 1: Revoke the Apple token when an account is deleted

Apple: apps with Sign in with Apple "should use the Sign in with Apple REST API to revoke user tokens" on account deletion. The app does not do it yet. No schema change, no new package.

**Files:** `apps/mobile/src/auth/auth.ts`, `apps/mobile/src/screens/delete-account/*`, `supabase/functions/delete-account/index.ts`, their tests, `docs/release.md`.

- [x] **Owner:** in the Apple Developer portal create a "Sign in with Apple" key for `com.cuongnv.paceplan`; set the key, key id and team id as function secrets on the cloud project. They never enter the repo or the chat.
- [x] Tests first. App: an Apple account asks Apple for a fresh `authorizationCode` and sends it; cancelled means no call; a Google account sees no Apple sheet.
- [x] Function: with a code, exchange it at Apple, check that it belongs to the caller's Apple identity, revoke, then delete the user. Without a code (Google, or the app version now on phones) it deletes as today.
- [x] All checks, `npm run test:functions`, `npm run e2e --workspace apps/mobile`.
- [x] After the owner's yes: deploy `delete-account`. Then on a phone, delete a test account made with Apple: PacePlan is gone from Settings > Apple Account > Sign in with Apple. Deployed, and tested by the owner on build 6, 2026-12-22.

## Task 2: Website, on release day

Moved 2026-12-22: the site says the app is on the App Store and its store buttons have no link yet, so it goes public only when the app is live. Until then the current pages serve App Store Connect: the root shows the contact email (Support URL), `/privacy/` is the Privacy Policy URL.

- [ ] `.github/workflows/pages.yml` builds `apps/web` in place of the old legal pages and also runs when `apps/web` or `packages/core` changes. `/privacy/`, `/terms/` and `/health/` keep their addresses.
- [ ] In the same PR: set `APP_STORE_URL` in `apps/web/src/main.ts`; remove `apps/mobile/scripts/site.mjs` and its npm script, and let `ci.yml` build `apps/web` instead.
- [ ] After the merge: the four addresses answer 200, and the root and privacy page still show the contact email.

## Task 3: Screenshots

- [x] Four plain screenshots in `docs/app-store/`, from the simulator with an invented runner: Today, session detail, Plan, plan choice. Not the Pace tab (it shows "VDOT" in large type) and not the review step (it names Jack Daniels): D2. iPhone 18 Pro Max, one of the sizes Apple lists for the large display (1320 x 2868, 1290 x 2796 or 1260 x 2736), PNG without transparency. Apple's page also names the medium display as required and says larger ones are scaled down: take a second set only if App Store Connect asks.
- [x] Framed images (asked by the owner 2026-12-22): a title in the app's font, a phone frame and a running track across the four images. `docs/app-store/frame.sh` makes them from the plain screenshots into `docs/app-store/framed/`. They replaced the plain ones in both slots of App Store Connect on 2026-12-22.
- [x] Header (3840 x 1646) and search results image (3840 x 2560), asked by the owner 2026-12-22: `framed/header.png` and `framed/search.png`, also made by `frame.sh`. Key content is inside Apple's safe areas. Uploaded to App Store Connect on 2026-12-22.

## Task 4: Final build

- [x] Task 1 merged, clean `develop`, all checks and E2E pass.
- [x] After the owner's yes, build and send **by hand** (`docs/release.md`, "To force a new build"). Task 1 changes only JavaScript, so the release workflow would publish an update, and a reviewer's first launch would still run the old code of build 5.
- [ ] The owner checks this build from TestFlight: Apple and Google sign-in, create a plan, sync, delete the account.

## Task 5: App Store Connect

- [x] **Owner:** Google Cloud > Audience is "In production" (2026-12-22). In "Testing" only listed users can sign in with Google.
- [x] Name, subtitle, keywords, description, Support URL, Privacy Policy URL, category Health & Fitness, copyright, price free, Vietnam (texts below). Saved as a draft 2026-12-22; Mac and Vision Pro availability are off, because the app is made and tested for iPhone only.
- [x] Screenshots: `docs/app-store/framed/medium` (1206 x 2622) in the required medium display slot, `framed/large` (1320 x 2868) in the large one.
- [x] Privacy label: the same 11 types as `ios.privacyManifests` in `app.json`, published 2026-12-22 (Photos or Videos added).
- [x] Age rating: 9+, shown as 12+ in Vietnam by Apple; answers approved by the owner 2026-12-22. "Health or Wellness Topics" is Yes, everything else No or None. The terms set no minimum age.
- [x] App Compliance > Regulated Medical Devices: declared "not a regulated medical device", the owner's answer 2026-12-22.
- [x] Review notes (below), build 6, manual release.
- [x] **Owner:** contact name, phone and email for App Review.
- [x] Content rights: "does not contain, show, or access third-party content", the owner's answer 2026-12-22.
- [x] After the owner's yes on the finished page: "Submit for Review". Submitted 2026-12-22 at 13:25: version 1.0.0, build 6, status "Waiting for Review".
- [x] Apple asked for information on 2026-12-22 at 20:26 (guideline 2.1, "New App Submission"; no bug named). The owner approved the answer and recorded the video on an iPhone. Replied 2026-12-23 at 10:17 with the video, and the same text is in the review notes: `docs/app-store/review-reply.md`.
- [x] After the owner's yes: "Update Review", then "Resubmit to App Review". Resubmitted 2026-12-23 at 10:19: version 1.0.0, build 6, status "Waiting for Review".
- [x] After the owner's yes: asked Apple about the review, sent 2026-12-28 at 09:39 with the "App Review Status" form of Apple Developer Support, case 103055864591. The status was still "In Review" (seen first on 2026-12-25). While a version is in review, the App Review page has no reply box.
- [x] Apple rejected build 6 on 2026-12-29 at 13:43, guideline 5.1.1(iv): before the permission sheet of iOS, the Apple Health screen had a "Kết nối" button (use "Continue" or "Next") and "Để sau" (the user must always reach the sheet). Fix approved by the owner the same day: one button "Tiếp tục", no "Để sau", and no more advice to choose all data when iOS asks for a time range.
- [x] Build 7 with that fix (PR 58), by hand (`docs/release.md`, "To force a new build"): the release workflow would only publish an update to build 6, and App Review could still see the old screen. In TestFlight 2026-12-29; the owner tried it and said it works.
- [x] After the owner's yes: build 7 chosen in version 1.0.0, reply sent and resubmitted 2026-12-29 at 15:38, status "Waiting for Review". Text: `docs/app-store/review-reply.md`.
- [ ] Approved: the owner presses release. Then Task 2, and the status in the spec, the roadmap and `docs/release.md`.

## Store texts (draft)

**Name:** PacePlan
**Subtitle:** Giáo án half và full marathon
**Keywords:** chạy bộ,marathon,half marathon,giáo án,pace,luyện tập,21k,42k,runner,chạy đường dài

**Description:**

PacePlan tạo giáo án half marathon và marathon từ chính kết quả chạy gần đây của bạn.

Nhập một kết quả gần đây để xem năm vùng pace tập, không cần đăng nhập. Khi có ngày đua, ứng dụng lập giáo án 12 đến 26 tuần theo số km, số buổi mỗi tuần và ngày chạy dài bạn chọn.

- Mỗi ngày biết chạy bài gì, bao xa, pace bao nhiêu
- Với marathon, ứng dụng gợi ý kiểu giáo án hợp với bạn và nói rõ lý do
- Có kết quả mới thì cập nhật pace cho các buổi còn lại
- Xóa tài khoản và dữ liệu ngay trong ứng dụng

Apple Health: nếu bạn cho phép, PacePlan đọc các buổi chạy (quãng đường, thời gian, giờ bắt đầu, giờ kết thúc, nhịp tim trung bình) để đối chiếu với giáo án. PacePlan không ghi gì vào Apple Health.

Pace và giáo án là ước tính để tham khảo, không thay cho lời khuyên y tế. Hãy hỏi bác sĩ trước khi bắt đầu nếu bạn có bệnh nền hoặc đã lâu không vận động.

**Review notes (English):**

The Pace tab works without an account: enter 10 km and 50:00 to see training paces. Saving a training plan needs an account, because the plan is stored on our server. Sign-in is only Sign in with Apple or Google; there is no password login, so please use any Apple Account. To create a plan: tap "Tạo giáo án", pick a half marathon 16 weeks from today, and follow the steps. Apple Health is optional (Hồ sơ > Apple Health), read only, and shows running workouts dated within the plan. Account deletion: Hồ sơ > Xóa tài khoản. The app is not affiliated with Jack Daniels or the owner of the VDOT name.

**Risk:** guideline 2.1 asks for a demo account. If the reviewer refuses to use their own Apple Account, the owner makes a Google account with a plan in it for them.

## Not in this plan

- Other languages, iPad, Android, paid features, an app preview video.
- Apple's server-to-server notifications.
- The external TestFlight beta and the interviews of spec 12: still useful, no longer a gate.
