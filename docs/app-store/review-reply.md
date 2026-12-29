# Reply to App Review

Apple's message of 2026-12-22, guideline 2.1, "Information Needed - New App Submission". The same text goes in the reply and in App Review Information > Notes (limit 4000 characters). Sent 2026-12-23 at 10:17 with a screen recording, which stays out of the repo because it shows the owner's email and name.

## Text

```
Hello,

Thank you for reviewing PacePlan. The answers below follow the numbers in your message. We tested build 6 on a physical iPhone before submitting it.

1. Screen recording
The recording is attached. It was made on a physical iPhone with the latest iOS and starts with opening the app. It shows the training paces without an account, then registration and login, creating and saving a plan, connecting Apple Health, signing out, signing in again and deleting the account. This iPhone had already given PacePlan permission to read Apple Health, so iOS does not show its permission prompt in the recording. Users cannot see each other's content in the app, and there is no paid content.

2. Purpose and audience
PacePlan is for amateur runners in Vietnam training for a half marathon or marathon. Many of them do not know how fast to run each session or how to build up to race day. The runner enters a recent race result and gets five training pace ranges. If they add a race date, a goal time and their current training, the app makes a plan of 12 to 26 weeks that tells them each day which session to run, how far and at what pace. This is general fitness information and not medical advice.

3. How to use the app
The app is in Vietnamese, so the button names are given with a translation.
- Paces, no account needed: open the "Pace" tab, enter 10 km and 50:00, and tap "Tính" (Calculate).
- Sign in: tap "Tạo giáo án" (Create plan), then use Sign in with Apple with any Apple Account. The first sign-in creates the account, so there is no registration form or app password, and we have no demo password to give you. "Tiếp tục với Google" (Continue with Google) works the same way with a Google account. A new account starts empty; the next step fills it.
- Create a plan: choose Half marathon, a race date about 16 weeks from today and a goal time of 1:50:00, then tap "Tiếp tục" (Next). Fill in the current training, review the plan, accept the note and tap "Lưu giáo án" (Save plan). The sessions are then in the "Hôm nay" (Today) and "Giáo án" (Plan) tabs.
- Apple Health (optional, read only): open the "Hồ sơ" (Profile) tab and tap Apple Health. The app only shows runs from the first day of the plan onward.
- Delete the account: in "Hồ sơ", tap "Xóa tài khoản" (Delete account), then "Xóa vĩnh viễn" (Delete permanently).
You do not need any sample files.

4. External services
- Supabase: sign-in sessions, database and server functions (Sydney, Australia)
- Sign in with Apple and Google Sign-In: authentication
- Apple Health (HealthKit): reads running workouts, only with permission
- Sentry: crash and error reports
- PostHog: usage statistics, not linked to the account
- Expo: app updates
The app's own code calculates the paces and plans. We do not use AI services, payment processors, advertising or outside data providers.

5. Regions
The app works the same everywhere. At launch we offer it only in Vietnam, in Vietnamese.

6. Regulated industry and third-party material
PacePlan is not in a highly regulated industry and is not a medical device. Its paces and training sessions are based on the method in the published book "Daniels' Running Formula" by Jack Daniels. The app names the book as its source and explains the method in our own words, without any pages or images from it. PacePlan is not affiliated with or endorsed by Jack Daniels or the owner of the VDOT name, and the app says so.

7. In-App Purchase
None. The app is free and has nothing to buy.
```

# Reply on guideline 5.1.1(iv)

Apple's message of 2026-12-29, build 6 rejected. Draft: not sent, waits for the owner's yes and for build 7.

## Text

```
Hello,

Thank you for the clear description. Build 7 fixes both points on the Apple Health screen ("Hồ sơ" > Apple Health):

- The button before the permission request now says "Tiếp tục" (Continue) instead of "Kết nối" (Connect).
- The "Để sau" (Later) button is gone. "Tiếp tục" is the only button on this screen, and it leads to the iOS permission request, where the user can allow or refuse access.

We also removed a sentence on this screen that advised users to choose all data if iOS asks for a time range. Apple Health stays optional: training paces and plans work the same without it.
```
