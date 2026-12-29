# PacePlan: Product Spec (v0.3)

Updated: 2026-12-21. This spec is in English; UI strings are Vietnamese. Background: `docs/superpowers/specs/2026-12-14-daniels-book-alignment-design.md` (book check) and `docs/superpowers/specs/2026-12-17-remaining-m1-screens-design.md` (Profile, reading pages). Where an older design or plan differs, this spec wins.

Training-rule sources: `docs/research/daniels-rules.md` (section numbers below are written "R§n"). Every rule in section 7 carries a label:

- **[DANIELS]**: from *Daniels' Running Formula*, 4th ed.
- **[OTHER]**: from other research, not Daniels.
- **[CHOSEN]**: our own product rule. It may change, but only by editing the spec first.

## 1. Overview

PacePlan is an iPhone app for self-coached amateur runners preparing for a half (HM) or full marathon (FM) with the Jack Daniels method. The user enters a recent result, the app computes VDOT, shows paces for five zones (E/M/T/I/R), generates a plan to race day, and reads the runs from Apple Health. When fitness changes, paces update.

## 2. Problem

- Free online plans don't know the runner's current fitness, so their paces are too fast or too slow.
- Runners who follow Daniels must look up VDOT tables, copy paces into a calendar, and rarely update them as they improve. Result: wrong intensity (E too fast, T too slow).
- Logging runs by hand is tedious, so runners stop logging and the plan drifts from reality.

## 3. Users

**Primary:** self-coached amateur runner, no coach, no paid app, HM or FM in the next few months, uses an iPhone, Vietnamese speaker.

**Not targeted:** people who cannot yet run 5K continuously; people with a personal coach.

## 4. Goals

**Project goals, in priority order:**

1. **Portfolio for senior React Native interviews.** When a choice is "useful for users" vs "shows senior skills", the second wins, unless it breaks a rule in section 7.
2. **Validate the product with real users** (beta, section 12). Real users and real numbers are part of the portfolio story.

**Senior skills the app must demonstrate:** HealthKit native module via Expo config plugin; three test layers (core unit, component, Maestro E2E); CI/CD with EAS Build and EAS Update (OTA); LLM response streaming in the UI; an AI agent with tool use and evals.

**Product goals:**

- A new user finishes the main flow and has a plan in under 3 minutes.
- Paces differ by at most 2 s/km from the reference calculator (7.1).

**Not doing (v0.x):** Strava, social features, payments, Android, miles, full offline, multi-language UI.

## 5. Main flow, by milestone

Anything outside the steps of the **current milestone** goes to the backlog (section 13).

### M1: full flow, no run log (until ~2027-01-10)

1. **VDOT calculator, no login.** Enter distance (5K, 10K, HM, FM or custom) and time. Show VDOT and the five zone paces.
2. **Login** with Google or Apple, no email login (owner 2026-12-12; Apple is required by App Store Guideline 4.8 when Google is offered, owner 2026-12-11), asked for only when the user taps "Create plan", which then leads on to the plan form. The result the calculator shows carries into the plan flow, wherever the plan is begun; editing the form takes it back, and after sign-in the Pace tab shows it again. A returning runner signs in from a row on the calculator, without a result, and lands on Today.
3. **View VDOT and paces:** E, M, T, I, R in min/km and km/h, each with one sentence on what it is for.
4. **Create plan:** goal distance (HM/FM), race date (12–26 weeks out), goal time, then a runner profile modelled on the book's "Hồ sơ người chạy" (owner 2026-12-14): average km/week over the last 6 weeks, longest run in the last 6 weeks (km or minutes, one of the two; core fills the other at E slow pace; minutes over 60 shown as hours and minutes, e.g. 2 h 30 min), runs per week (3–6, HM 3–7), long-run day, fast workouts in the last 6 weeks (FM only: yes/no; tempo, intervals and varied-pace runs count, owner 2026-12-21), consistent running (< 4 / 4–5 / ≥ 6 weeks); optional name, birth year, sex, weight, height (shown and edited in Profile). The goal step says so when the new plan will replace an active one, when it uses the saved VDOT instead of a result just typed on the calculator, and when the saved result is over 6 or 12 weeks old (the warnings of 7.2). What was typed stays when the runner goes back or away; the goal, the training answers and a calculator result not yet saved are also kept on the phone, for the same account, until the plan is saved or the runner signs out, so an app that iOS closed loses only the personal fields (owner 2026-12-21). FM: the app suggests one of six plans (7.3) with its reasons and the user may switch to another offered plan. Disclaimer checkbox. The app generates the plan by week.
5. *Removed (owner 2026-12-17): runs are never logged by hand; they come from sync (step 7).*
6. **Update VDOT:** from a new result (Pace tab, or the detail of race day or of a plan session marked "may be replaced by a race", from that day on). The app proposes a new VDOT; on confirm, paces from today on change.

### M2: sync, evaluation, AI (until ~2027-02-10)

7. **Apple Health sync** (section 8): connect on its own screen, runs appear by themselves; the only run of a session's day is tied to it, and with several the runner picks one in the session detail (owner 2026-12-20).
8. **Session evaluation and plan feasibility:** computed in `packages/core` (7.7–7.9), shown as labels.
9. **AI coach** (section 9), built in this order: (a) explanation, (b) agent with tools, (c) evals.

If M2 runs late, cut 9c first, then 9b. Steps 7 and 8 stay.

## 6. Screens

| Screen | Content | Notes |
| --- | --- | --- |
| Today | The current week: its km and the km run, and a Mon–Sun strip (a zone badge per session, a flag for the race, the km run, a check mark; a day with a session or runs opens its screen). Then today's session with its target paces (tap opens it too, owner 2026-12-20); on a rest day "Hôm nay nghỉ" and the next session ("Bài tiếp theo") | The first screen after sign-in. Without a plan ("Chưa có giáo án") or after the race ("Giáo án đã kết thúc."): a pinned "Tạo giáo án". M2: below the session, the runs of today from Apple Health; a tap opens the run's detail (owner 2026-12-20). With an active plan and Apple Health not connected on this phone: a row "Kết nối Apple Health", until the runner has answered the question of iOS ("Để sau" removed after App Review, owner 2026-12-29). When the last sync failed: "Chưa đồng bộ được với Apple Health.", a tap opens the Apple Health screen (owner 2026-12-21). When a new version is downloaded: a banner "Có bản mới" under the title; its button "Cập nhật" restarts the app into it (owner 2026-12-20) |
| Plan | A summary (goal, FM plan name, race date, goal time, weeks, highest week km), then one card per week: date range, week km, every day with its session or "Nghỉ". Opens at the current week, and goes to the new one when the week changes while the app is open; tapping a session shows its steps and paces: easy running before and after the fast part under their own titles ("Khởi động" / "Thả lỏng" below 4 km, "Chạy nhẹ" from 4 km, in every session with a fast part; a timed part counts at the middle of the E pace; owner 2026-12-17), the recovery on its own line ("sau mỗi lần" when another fast step follows the reps, none between the last fast step and the closing easy run; owner 2026-12-20), an estimated time from the E pace range, a static heat note under the session ("above 28°C, run by effort, not pace"; owner 2026-12-20), and a note, closed by default, with the book's advice per workout type (fixed text, no AI; none on race day) (owner 2026-12-16). Completion % per week comes with sync (M2): the km run, free runs included, against the week's planned km without the optional sessions (owner 2026-12-21); the week total shown includes them. A week without planned km shows only the km run. Here and in Today's strip a day shows the km of all its runs, and a check mark when its session has its run. A day without a session but with runs opens the same screen with its run list, where a tap opens the run; beside a session, each run has "Xem chi tiết" (owner 2026-12-21) | Weeks are calendar weeks, always Monday to Sunday, numbered from 1; days before the plan or after the race show "–" (owner 2026-12-16). Display only: training weeks (7.3) keep their own start day, and limits and paces come from them. A week has at most one tag, "Giảm tải" before "Tuần hồi phục", from the training weeks that hold at least half its days. No phase names; a training week may have no session, shown as "Không có bài tập" (owner 2026-12-15). No drag-to-reschedule. Week km and peak km shown = km of the sessions, without the race, not the planned week km (owner 2026-12-16), to the nearest whole km; a plan's total km is the sum of its week km, and the percent done divides by the km before rounding (owner 2026-12-21) |
| Pace | Without a saved VDOT: the calculator. With one: current VDOT, 5-zone table (min/km and km/h), VDOT history with "Sửa" on the newest entry, "Enter new result" | Calculator works without login |
| Profile | Fourth tab. Personal data (name, birth year, sex, weight, height; all optional) with an edit form; goal, runs/week, new plan (asks first when it replaces an active one); Apple Health, connected or not; links to the reading pages; sign out; delete account. Later in M2: HRmax (optional), AI opt-in | Account deletion is required by the App Store |
| Reading pages | Terms, privacy policy, health note, help and FAQ, training method (Jack Daniels, the five paces, the plan's phases, what PacePlan decides by itself; owner 2026-12-21), about, licenses: in the app, one shared screen, open without login | Texts: design 2026-12-17, section 8; the method page is checked against the book and written in our own words. A privacy policy link in the app is required by the App Store. A link to no screen shows "Không tìm thấy trang" in the same screen; the goal step and the new-result form, opened from a link with no screen below, have "Đóng" too |
| Apple Health (M2) | Opened from Profile and from Today. Says what is read (running workouts: distance, time, start, end, average heart rate) and where it is stored, then one button, "Tiếp tục", which always leads to the question of iOS (App Review 5.1.1(iv), owner 2026-12-29). After that: status, last sync, sync now, stop. If no run arrives, it says where to turn access on in iOS Settings. It also says that runs without a distance, for example on a treadmill, are not synced (owner 2026-12-21) | Read only. Nothing is read for an account that has not tapped "Tiếp tục" on this phone |
| Coach (M2) | AI chat, streaming answers, agent suggestions to accept/reject | Only after AI opt-in |

Km only. UI in Vietnamese; all strings live in one file, the texts of the reading pages in a second one. A planned session is a "bài tập", a run is a "buổi chạy"; "buổi" alone only counts runs per week and stands in the plan name "Hai buổi chính mỗi tuần" (owner 2026-12-21). Zone letters stay E/M/T/I/R, with the zone's name beside them (Threshold, Interval, ...); pace is written `5:12/km`, a duration `3 phút 30 giây` (never `3:30`), a distance in m under 1000 m and in km from there (owner 2026-12-16).

## 7. Business rules

All thresholds live in one file, `packages/core/src/rules.ts`. Each constant has a comment with its label (`[DANIELS Ch.x]`, `[OTHER]`, `[CHOSEN]`). The values are not user-editable and there is no remote config.

### 7.1 VDOT

Daniels–Gilbert formula, v = velocity (m/min), t = time (min):

```
VO2      = -4.60 + 0.182258 * v + 0.000104 * v^2
%VO2max  = 0.8 + 0.1894393 * e^(-0.012778 * t) + 0.2989558 * e^(-0.1932605 * t)
VDOT     = VO2 / %VO2max
```

- The app shows, saves and computes paces from VDOT at one decimal, so the Pace tab and a plan agree (owner 2026-12-16).
- VDOT reference: the official calculator at vdoto2.com. Test fixtures record the date they were captured.
- **Paces** [DANIELS Table 5.2 p136–138, fit; owner 2026-12-14]: formulas fitted to the book, never a copied table (the app is published). T = pace at 88% of VDOT, I = 97.5%, E = a fast and a slow fraction of VDOT (fitted, about 73% / 63%), M = predicted marathon pace plus a fitted slowdown below VDOT 46 (the book's M is 11 s/km slower at VDOT 30, 2.5 at 40), R = I minus a gap per 400 m: 7.7 s at VDOT 30, 8.9 s at 38, 8.6 s at 47, 5.9 s by 52, 6.8 s at 74, 6.2 s at 85 (the book's 6/7/8-second rule, p136, as its table applies it; refitted over all 56 rows 2026-12-21, max error 1.7 s/km). Below VDOT 30, reached only by the training VDOT of a marathon block, I and R follow Table 5.3 within 2 s/km at 27, 28 and 29 and run on into 5.2 at 30 (owner 2026-12-21). Constants and fit errors live in `rules.ts`.
- Pace fixtures: a sample of book Table 5.2 rows (VDOT 30–85). Max error 2 s/km per zone; paces stay ordered and continuous for VDOT 27–85; 27 is the lowest a training block uses (4-week cycle, 30 − 3).
- The app states that VDOT and paces are estimates.

### 7.2 Inputs and validation

- Custom distance: 1500 m to 42.195 km. Duration: 3.5 min to 6 h.
- The result's VDOT, as shown with one decimal (7.1), must be 30.0 to 85.0 (both included); otherwise the result is rejected [DANIELS Table 5.2 starts at 30; Table 5.3 (20–29) has no E paces]. A blocked result shows a message only, saying the app does not support this result yet (owner 2026-12-11).
- Result age: up to 6 weeks is normal. 6–12 weeks: accepted with a warning that paces may be off. Older: a warning that asks for a newer result; the calculator still works. The goal step of a new plan shows the same warning for the saved result behind the VDOT; it does not block (owner 2026-12-21). No 5K time-trial guide (owner 2026-12-17).
- No "can you run 5K without stopping" question: a runner who uses the app already can (owner 2026-12-16). The 5 km lower bound of the longest run below stays.
- Goal time: same duration bounds; a time faster than VDOT 85 for the goal distance is also rejected (owner 2026-12-15), e.g. `430` read as 4 min 30 s instead of 4 h 30.
- Race date: 12–26 weeks out [owner 2026-12-14: 12 = the shortest book plan, 26 = the longest]. Below 12 weeks plan creation is blocked with the reason. The calendar offers no day after 26 weeks (owner 2026-12-20).
- Create-plan bounds [CHOSEN, owner 2026-12-13, D2v]: current km/week 0–200; longest run in the last 6 weeks 5–50 km and at most the current km/week (the window of the book's runner profile, owner 2026-12-14). Below 5 km FM's 110% long-run cap never grows past the 0.5 km rounding. The longest run may be given in minutes (20–300) instead: its km are estimated at the slow E pace, and an estimate under 5 km or over 50 km is refused with that reason. Runs per week: 3–6, HM up to 7 as the book's tables run every day [DANIELS p301; owner 2026-12-21].
- One active plan per user. Creating a new plan archives the active one; an archived plan and its sessions are kept, read-only. Synced runs (M2) are kept, tied to their date; a run matched to a session still points to it after the plan is archived. [CHOSEN, owner 2026-12-12, D3; confirmed 2026-12-13] A stored plan does not change when the plan rules do, and the app does not tell its runner that a new plan would differ (owner 2026-12-21).
- A save that failed may be stored or not: its answer can be lost on the way. The next try makes no second plan when the active one has exactly its input, and a result the runner corrected since then replaces the one that was tried, also when the form was closed in between and the app could not load, so neither the plan nor the VDOT history holds it twice. Leaving the screen after a failed save loads the data again (owner 2026-12-21).
- Personal data: a save sends only the fields the runner changed, so it does not undo what another phone saved (owner 2026-12-21).

### 7.3 Plan generation (R§1–6, R§10; book chapters 13–14)

Rules come from *Daniels' Running Formula* chapters 4, 13 (HM) and 14 (FM); full decisions and page references in `docs/superpowers/specs/2026-12-14-daniels-book-alignment-design.md` (section 5). The app digitizes the method, so the book wins where it has a rule; our own rules are [CHOSEN] and only fill gaps (owner 2026-12-14). Book cells are stored as numbers (zone, distance, reps, rest) with a page label, not as book text, and run as printed (owner 2026-12-20).

**Tables used** [DANIELS]. HM: 13.1–13.3, day by day (p303–311). FM: Basic 14.2, 2Q 14.3 (7 bands by P), 4-week cycle 14.4, 5-week cycle 14.5, Final 18 14.7 (km) and 14.8 (time), Final 12 14.9.

**Plans.** HM has one framework (Ch.13, native 24 weeks, Phases I–IV of 6 weeks, up to 3 Q days a week from Phase II). FM has six (Ch.14): Basic (18 weeks, 3–6 runs, run/walk then time-based), 2Q (18 weeks), 4-week cycle (26 weeks, every 4th week E only), 5-week cycle (repeatable), Final 18 weeks (km or time variant, for ≥ 125 km/week), Final 12 weeks. The suggestion also returns the rule that chose the default (no fast workouts, low km, Final 18, 4-week window, 2Q window, steady runner, fallback), so the choice screen can say why each other plan is not the main one (owner 2026-12-15).

**Basic by runs per week** [DANIELS p315; 6th run CHOSEN]. In weeks 18–10: 3 runs do sessions A, C, E; 4 add B; 5 do all five; the 6th run repeats A while A has walks (B in weeks 13–12, where A holds T), else it is 30 min E. In weeks 9–2 the two Q come with 30-min E runs. Race week with 3–4 runs uses days 5, 7, 3, 1 before the race, in that order, so no two runs stand on consecutive days [CHOSEN]. Sessions A–E stand 1, 2, 3, 5 and 6 days after the long-run day; in week 10 D and E stand 4 and 5 days after it, so a rest day comes before week 9's first Q [CHOSEN].

**Fitting the race date** [DANIELS p300–309, p334–335, p357]:

- FM with fewer weeks than the plan's length: its last N weeks. With more: base weeks first (E + strides, staircase volume); Basic repeats weeks 16–18 instead, and the 5-week cycle repeats its cycles.
- HM from 18 weeks: Phases II–IV keep 6 weeks each and Phase I takes the rest, none at 18 weeks (warning: 7.4). Below 18 weeks II, III and IV give up weeks in turn, II first [CHOSEN], each ≥ 4 weeks and keeping its last weeks.
- A plan whose fit breaks its minimum is not offered. FM sessions count back from the runner's long-run day ("Week structure"), so the days of the first book week that would fall before the plan are left out.

**Training weeks.** They count back from the race and differ from the calendar weeks on screen (section 6). HM weeks end on the race's weekday; FM weeks start on it, and FM race week holds 8 days. Days left over at the start:

- 4–6 days are week 1, with the week's km × days / 7, rounded down; in Basic and Final 18 by time the week's km is the sum of its sessions, as in every week.
- Fewer than 4 days are week 0 [CHOSEN]: E only, `max(1, round(runs/week × days / 7))` runs on its last days, km = current km × days / 7, strides from the 3rd run, no run longer than the runner's longest. Basic leaves week 0 empty. Week 0 is not a training week.

Labels [CHOSEN]: "Giảm tải" is HM weeks 23–24 and FM week 2 and race week; "Tuần hồi phục" is an E-only week of the 4-week cycle.

**Weekly volume.**

- Staircase [DANIELS p85, p302]: one step every **4** weeks, `step = min(1.6 km × runs/week, 16 km, 10% × level)`; the level is rounded down to whole km at every step. The book's 16 km never limits: 1.6 km × 7 runs is 11.2 km.
- Peak caps [CHOSEN]: 3/4/5/6 runs → 45/65/85/110 km (FM); the cap only limits growth: a runner above it keeps their current km (owner Q-a1, 2026-12-14). HM [DANIELS p301–302]: keep the runner's km, step (+1.6 km a run, ≤ 16 km, no 10% limit) only when starting at ≤ 80 km, ≤ 129 km; no cap by runs/week (owner 2026-12-14). Steps stop after Phase II, so 129 km is never reached: the highest stepped level is 113 km (80 km, 7 runs). A runner above 80 km keeps their km. Week 23 is 85% of the peak [CHOSEN].
- FM plans with P patterns: P = the longest week the runner really runs in the plan [DANIELS p320] = the staircase level of the last week that has the table's largest fraction; the band of the printed tables is the one that holds this P (owner 2026-12-21). Near a band's edge it can happen that no band holds its own P: the lower band's longest week lies in the next band, and the next band's in the lower one. Then the lower P and its band hold [CHOSEN, after the owner's answer that the lower band wins]. Week km = min(fraction × staircase peak, staircase level that week, P); the staircase peak is the level of the last full week, up to one step above P. Fractions not printed as one number [CHOSEN]: Final 12 week 12 is 0.9 (printed 0.8–1.0) and week 2 is 0.7 (not printed); Final 18 week 17 is 0.65 (printed 0.6–0.7). **Open for the owner:** at low weekly km there is almost no taper before race week. The last full week of 2Q is on average 0.95 of the longest one for runners at 40–60 km a week (single plans up to 0.99), 0.90 at 61–80 km, 0.86 at 81–89 km and 0.7–0.8 from 90 km; in the 5-week cycle, which ends with 2Q's weeks, 0.93 at 40–60 km, 0.88 at 61–80 km and 0.77 at 81–130 km. The book's fraction for that week is 0.9 for a P up to 89 km, 0.8 up to 113 km and 0.7 above. The strict rule, fraction × P, would keep these fractions but take plans away from runners at 40–60 km.
- No 10% rule (Daniels does not use it; the book's P patterns break it; owner 2026-12-14).
- Time-based plans (FM Basic, Final 18 time variant): sessions are durations; the zone caps do not cut them (D19, owner 2026-12-14). Basic has no staircase: week km = its sessions. Final 18 time: the staircase only budgets the E runs; week km = its sessions (owner 2026-12-15), with 0.7 and 0.65 of the staircase peak as the budget of its last two full weeks, as the km table (owner 2026-12-21). Basic long runs keep the 110% rule below, against any earlier run (owner 2026-12-15); km is an estimate, each piece at its own zone's pace (E at the slow end, walk at 6 km/h) (owner 2026-12-14). An M session over min(29 km, 110 min) only shows the `mOverCap` warning.

**Training-block VDOT** [DANIELS p321, p336], by weeks to the race: 2Q trains at VDOT_now − 2 in weeks 18–13 and in base weeks before them, − 1 in weeks 12–7, VDOT_now from week 6. The 4-week cycle trains at − 3 in weeks 26–19, − 2 in 18–11 and − 1 in 10–1, never at VDOT_now. Other plans use VDOT_now. The base is always VDOT_now (7.4).

**Long run.** FM: ≤ 30% of the week below 64 km, else ≤ 25%; ≤ 150 min [DANIELS p85, p354]. The plans whose tables print the long run (2Q, 4-week cycle, Final 12, Final 18 km and time) run it as printed: the least of the printed km, the printed minutes and 150 min, rounded down to 0.5 km, with no share of the week and no 110% rule, as the book's own tables pass 25% (p324–327; owner 2026-12-20). The 5-week cycle prints no size and keeps the limits, the 150 min below 64 km a week too (owner 2026-12-21). HM: ≤ min(25% of the week, 120 min), 150 min in Phase I [DANIELS p301, p303], and no 110% rule, as it is not in Ch.13 (owner 2026-12-21). Within that, week 10 is ≤ 90 min and week 22 ≤ 20% of the week and 110 min, never under the 30-min minimum E run; week 23 is 90 min E [DANIELS Tables 13.1, 13.3]. The time cap uses the slow end of E. [OTHER, Frandsen et al. BJSM 2025] ≤ 110% of the longest run in the last 6 weeks (42 days; owner 2026-12-15). FM Basic: this rule only, counting any earlier run; a long run over it is cut and loses its book minutes (owner 2026-12-15).

**Printed sessions stand** (owner 2026-12-20): every M, T, I and R piece of Tables 14.3, 14.4, 14.7 and 14.9, and of the last 3 weeks of the 5-week cycle (2Q's), runs at its printed size with its printed rests, whatever the week km. A plan is too big for a runner when the Q and long sessions of a full week are longer than that week's km; it is then hidden (below), never shortened. In marathon plans the sessions of the book week count, against the km its share of P gives, so the race weekday and the long-run day seldom decide which plans a runner gets: only at the border, where the first book week starts before the plan or on its first day and its Q1 no longer counts (seen for the 4-week cycle at 44–49 km/week with 12–13 weeks); the calendar week they are cut into may then hold a few km more than its own km (at most 4, in the 5-week cycle 7: "Plan check"), and gets no E run [CHOSEN 2026-12-21, not confirmed by the owner]. This check, the HM fit check below and the longest earlier run of the 110% rule count neither timed recoveries nor the recovery after the last rep: counting them there would take plans and printed amounts away and lengthen Basic long runs (owner 2026-12-21).

**HM printed amounts** [DANIELS Tables 13.1–13.3; owner 2026-12-21]: from a 48 km peak, the book's bar for Phase II (p300), the sessions whose cells print their amounts (weeks 9, 14, 16, 18, 19, 20 Thursday, 21, 22's 60 min M, 23, 24) run uncut. A calendar week whose printed Q and long sessions plus one 30-min E run are longer than its km, and any plan under that peak, uses the limits below instead [CHOSEN]. Before a Sunday race, week 23 holds race week's first 45-min E run: that run stays and is the one E run counted. Race week's T is sized by the peak week.

**Quality limits per session** where the app sizes the session: HM cells with an open amount, all HM cells under a 48 km peak, and the 5-week cycle before its last 3 weeks (fast portion only) [DANIELS Fig 4.1, p303–308, p353–354]:

| Zone | Limit | Reps | Recovery |
| --- | --- | --- | --- |
| M | week ≥ 64 km: < min(20%, 29 km); else < 30%; always ≤ 110 min. HM M days ≤ 10% and ≥ 6 km, but the 60 min M of week 22 uses the general limit, so under a 48 km peak it is up to 30% of the week (owner 2026-12-21) | continuous or segments | — |
| T | ≤ 10% and ≤ 24 km; continuous ≤ 20 min | 1600 m in the 5-week cycle; HM as the cell prints; HM week 22: exactly 5 min, as many as fit | 1 min per 5 min of the rep, whole minutes, at least 1 min (owner 2026-12-21); HM cells keep their printed rests |
| I | ≤ min(8%, 10 km); H by time ≤ time of min(10 km, 8%) at 5K pace | ≤ 5 min (1000 m, or 400 m when 1000 m > 5 min) | jog ≤ rep time: in the 5-week cycle the rep time rounded down to 30 s, in HM as the cell prints |
| R | ≤ min(5%, 8 km) | ≤ 2 min (400 m, or 200 m when 400 m > 2 min) | jog of the rep's distance, 400 m after 400 m, as the 2Q cells print it (owner 2026-12-21) |

- HM reps keep the length the cell prints at every VDOT, also where the pace makes them pass the times of the "Reps" column (owner 2026-12-21): 1000 m I lasts over 5 min below VDOT 37 (5:54 at 30), 400 m R over 2 min below about VDOT 34 (2:14 at 30), and one 3200 m T is 20:29 at VDOT 30. Only the 5-week cycle changes to the short rep.
- Combos [DANIELS p308, p354]: I with R → ½ each (5-week cycle); E + M + T of HM week 21 → T ½ where it does not run as printed. The other HM sessions that mix T, I and R (weeks 7–12, 14, 16–18, 21) use each zone's full limit, not ½ or ⅓, and never more than the cell prints, also under a 48 km peak (owner 2026-12-21). HM weeks 8, 11 and 17 (repeated T, then 4 × 200 R) run at least 6 km of T within the 10% (p303): p308's halves stand in the Phase IV text (owner 2026-12-21).
- Limits use that week's km. Floors [CHOSEN]: T 3 km, I 2.4 km, R 1.6 km. When a cap is below a floor or below a book minimum, the session becomes E + strides (owner 2026-12-14).
- In a session that mixes T, I and R the floors of the parts are T 1.6 km, I 1 km, R 0.8 km (owner 2026-12-14). A part under its floor is left out; an HM session of T and R without its T part becomes E + strides.
- HM week 21's E + M + T, where it does not run as printed: at least 10 min E before the M, no T when it is under 3 km. There and in week 19's M + T + M, less than 6 km of M (in week 19 the two M parts together) makes the session a plain long run [CHOSEN].
- No "≥ 80% easy" rule (not in the book; owner 2026-12-14).

**Week structure.**

- Q days: FM 2Q: Q1 on the long-run day, Q2 three days later (2 E days before Q2, 3 after) [DANIELS p319–320; owner 2026-12-14, D5]. All marathon plans keep their book weeks on one line of dates (owner 2026-12-21): the last Q1 (book week 2) is on the runner's long-run day, the last one at least 14 days before the race (14 to 20 days), the earlier book weeks count back from it in whole weeks, and the other sessions keep their days after Q1 (Q2 + 3, R / I + 4 in the 5-week cycle, A–E in order in Basic); race week counts back from the race. The up to 6 days this leaves between book week 2 and race week hold E runs only. The calendar weeks, their km, their share of P and their training VDOT stay tied to the weeks to race, so a calendar week may hold Q2 of one book week and Q1 of the next. A session takes the VDOT of its calendar week, so where the VDOT steps up (2Q book weeks 12 and 6) Q1 and Q2 of one book week can run at different VDOTs [CHOSEN]. Basic holds one run more than chosen in the calendar week where book weeks 10 and 9 meet [CHOSEN]. A recovery week (E only in the 4-week cycle) is the calendar week with most of its days, and may end with the next Q1 [CHOSEN]. With the long run on the race's weekday book weeks and calendar weeks are the same. In a Final 18 week with two sessions the first printed one is on the long-run day and the second 3 days later, so in weeks 3, 8 by km and 4, 10, 12 by time the L falls on the long-run day + 3 [CHOSEN 2026-12-21, not confirmed by the owner]. HM follows Ch.13's day pattern on one line of dates: the last long run is on the runner's long-run day, the last one ≥ 20 days before the race; weeks 1–21 count back from it and weeks 22–24 from the race, a day earlier for a Sunday race so every session keeps its weekday in Table 13.3 [DANIELS p311; owner 2026-12-21]. A calendar week holds at most 3 Q (2 with 3 runs); where two phases meet, the earliest Q besides the long-run day's becomes an E day [CHOSEN]. The same happens while the hard sessions of a full week are longer than its km, counted as in "Printed sessions stand" (owner 2026-12-21). From the T + I + R session of week 21 to the T of week 22 there are 5 to 12 days (the book: 6), with one long run between, as week 21 counts from the long-run day and week 22 from the race; nothing is added there (owner 2026-12-21). HM with 3–4 runs [CHOSEN, owner 2026-12-14]: allowed with a warning "sách khuyên từ 5 buổi"; 3 runs → the long-run day + the week's T session, 4 runs → the long-run day + 2 Q; in Phase III the session 4 days after the long run moves to 5 days after it, so an E or rest day stands between the two.
- E runs take the free days of the week in this order, counted in days after the long-run day: that day itself when it holds no session, then 4, 2, 6, 3, 5, 1 [CHOSEN].
- A gentle start (owner 2026-12-21): the day a plan is made never holds a long or quality session. The session of that day becomes an E run sized like the week's other E runs (30 min in Basic), or a rest day when the week has no run left for it. A first week of 4–6 days holds runs/week × its days / 7 runs, rounded, never fewer than its Q and long sessions (Basic keeps its printed days).
- Race week by runs per week. FM (not Basic with 3–4 runs) takes days 7, 5, 6, 4, 3, 1, 2 before the race in that order [CHOSEN]: day 5 is the table's short T session, the others E at the book's minutes. HM with 5 or more runs keeps the T and adds the book's E runs of days 6, 5, 3, 1, 2 in that order [CHOSEN]; before a Sunday race every day is one earlier.
- HM race week with 3–4 runs (owner 2026-12-21), as Basic's: T and 90 min E stay on their days, and besides them a 30-min E run stands 3 days before a Sunday race (4 runs: also the day before the race) or 2 days before a race on another day, so from the 90 min E on no two runs stand on consecutive days [CHOSEN]. With 4 runs and a race that is not on Sunday no day is left for the fourth run. In the week before, the E runs take the days with the fewest runs next to them, those next to the 90 min E last.
- Minimum E run [DANIELS p83]: 30 min at the slow E pace, rounded up to 0.5 km; fewer runs when the week cannot fill them, race week included.
- An E run is never longer than that week's long run [CHOSEN, owner 2026-12-11]; in a week without a long run (not Basic, whose minutes are the book's), than the long run that week would allow, at least the 30-min minimum (HM owner 2026-12-19, FM owner 2026-12-21). In the marathon plans that print their long runs that is 150 min. Race-week E runs keep the book's minutes and are exempt (owner 2026-12-14).
- Strides [DANIELS p300–310, p316, p320, p355]: 6 × 20 s in FM, on the E days nearest Q1 + 1 and Q1 + 6; the 5-week cycle keeps its printed 6 or 8; Basic as its cells print. HM: 15 s; 10 on three days a week in Phase I, then the printed 6 or 8 on the days the tables mark (none in weeks 8, 9 and 12, one day in 7, 10, 11, 18 and 21, else two), on the nearest E run when that day has none. None in the last 2 weeks of FM (3 in the 5-week cycle) and the last 3 of HM, also not on an E run that stands for a Q there.
- Warm-up and cool-down: 10 min E each in HM sessions and in `qualitySession`; FM book cells carry their own printed E pieces and get none added [CHOSEN within the book's sessions]. Final 18 by time prints none: its sessions that start with T get 10 min E, those that start with M start at M [DANIELS p369; owner 2026-12-21]. Its 15 min of I are 5 × 3 min, 10 min are 5 × 2 min (owner 2026-12-21), each jog as long as the rep [DANIELS p369].
- Max 1 session per day. FM: no two hard days in a row, no I or R the day before a long run, and in a week with a long run and two Q one of them stands 2–3 days from a long run. Exempt from the first: the 5-week cycle (below).
- FM 5-week cycle [DANIELS p355–356; owner 2026-12-14]: T on long-run day + 3 and R / I the next day, and M weeks hold 3 Q (M run, T, R); it is exempt from the FM "no hard days in a row" and "2 Q a week" rules. FM Basic allows 3 Q a week too (weeks 13–12 of Table 14.2 hold 3 T runs) (owner 2026-12-14).

**Races inside the plan.** No automatic mid-plan test (owner 2026-12-14). Plans keep the book's suggested race slots as normal sessions marked "may be replaced by a race". The book's race rule, not in code until user-added races are built (backlog): a race replaces that week's Q1, 3 E days before, one moderate T session 4 days before a weekend race, then 1 E day per 3 km raced [DANIELS p309, p320, p354].

**Plan check.** `validatePlan` checks a plan against these rules: generated ones now, the coach's proposals in M2 (section 9). Besides the limits per session and per week and the days between hard sessions it finds: a session outside its week's days; all sessions of a full week over its km by more than 1 km [CHOSEN], counted as in "Printed sessions stand" where printed sessions decide (plans by time have no such check, the race week and its first E run are left out); an E run under 30 minutes (runs with walks are the book's); an E run longer than its week's long run, or, in a week without one, than the long run the week would allow (not Basic, whose minutes are the book's; week 0: the runner's longest run); an I rep over 5 minutes in a session the app sizes (the 1000 m of the HM cells stand). Three rooms of a full week, each only for one without an E run and counted on its hard sessions; with an E run it is always 1 km: a 5-week cycle week the app sizes may pass its km by 1.5 km (its hard sessions alone can be longer than the km, seen only above VDOT 75, by up to 1.3 km, and no rule says which one gives way); a marathon calendar week that holds sessions of the next book week by 4 km, in the 5-week cycle by 7 km (the largest in generated plans: 4.0 and 6.7 km); every other by the 1 km above [CHOSEN 2026-12-21, not confirmed by the owner]. A plan that is too big for the runner ("Printed sessions stand") is found as such, not a second time for where the calendar cuts its weeks. So each hard session of a full week is held against its calendar week's km, and a printed one also against its book week's.

**Plan suggestion (FM)** [CHOSEN thresholds; book p319, p357–358 where noted]. Offered: Basic always; 2Q with ≥ 5 runs and consistent ≥ 6 weeks; 4-week cycle with ≥ 5 runs and consistent ≥ 4 weeks; 5-week cycle with ≥ 5 runs; Final 18 (km and time) with ≥ 125 km/week and longest run ≥ 120 min, the time variant only with ≥ 5 runs (owner 2026-12-16: with 3–4 runs the weeks stay well below the runner's km); Final 12 with 12–17 weeks, consistent ≥ 4 weeks and ≥ 5 runs (D9). A plan is hidden when its fit is impossible, a full week has no run (Basic exempt; owner 2026-12-19), or the printed Q and long sessions of a full week, the race week left out, are longer than its km (owner 2026-12-20). No free-time question (owner 2026-12-14, Q-e1); missing profile fields count as the least fit answer. Default, first offered match: no fast workouts in 6 weeks or < 40 km/week → Basic; Final 18 conditions → Final 18 (km; the time variant is offered, never the default); 19–26 weeks → 4-week cycle; 12–18 weeks and consistent ≥ 6 weeks → 2Q; from 60 km/week and consistent 4–5 weeks → 4-week cycle, at any number of weeks (owner 2026-12-21); otherwise Basic. The screen shows the default with its reasons and the other offered plans with 1–2 sentences each, in our own words, and on every plan its total km, highest week and longest run, the race left out (owner 2026-12-20).

**Session model.** A session is an ordered list of steps `{ zone, distance | duration, repeat?, recoveryM? | recoveryS? + recovery? }` stored as JSON; `recovery` is what the runner does in a timed recovery, as the book's cell prints it: `jog`, `walk` (Basic) or `rest` (owner 2026-12-16). Strides rest 1 min [DANIELS p316, p320], 45 s in HM Phase I [DANIELS p300]; zone `W` (walk) is added for the Basic plan. Changing VDOT recomputes paces from steps; it never rewrites the structure.

**Km of a session** (owner 2026-12-21) = every rep plus every recovery the runner takes on the move: between the reps, and after the last one when it is taken ("sau mỗi lần", section 6). A timed `jog` or `walk` stores both `recoveryS`, which the screen shows and the time uses, and `recoveryM`, its estimate in whole metres: a jog at the slow E pace of the week, a walk at 6 km/h. A standing `rest` and strides count 0 km. A timed E piece inside a book cell holds its metres at the slow E pace, rounded down to the metre; whole E runs keep the 0.5 km rounding above. The E runs of a week fill what these km leave. A plan stored before 2026-12-21 has no `recoveryM` on its timed recoveries: its timed jogs and walks count 0 km, as before, until a new plan is made.

### 7.4 Goal and minimum checks (R§8–9)

**Goal warning** [CHOSEN]. `gap = VDOT_goal − VDOT_now`, where VDOT_goal comes from the goal time. N = the training weeks of the plan, week 0 not counted.

| Condition | Label |
| --- | --- |
| gap ≤ 0 | Realistic, maybe conservative |
| 0 < gap ≤ N/6 | Achievable |
| N/6 < gap ≤ N/4 | Ambitious |
| gap > N/4 | Unrealistic; suggest the time at VDOT_now + the Achievable threshold (N/6, or N/6 × 1.5 below VDOT 40) |

- If VDOT < 40, multiply both thresholds by 1.5.
- HM "no Phase I" warning (plans of ≤ 18 weeks): skipped only with ≥ 5 runs, ≥ 48 km/week **and** consistent running ≥ 4 weeks; a missing answer counts as < 4 (owner 2026-12-15).
- FM: if peak km < 60, add "VDOT from shorter races often over-predicts the marathon".
- FM: if a full training week (not a first week under 7 days, not the race week) holds only its two hard sessions, because they leave less km than the 30-min E minimum, add "Có lúc 7 ngày liền chỉ có 2 buổi, vì hai bài chính đã chiếm gần hết số km." (owner 2026-12-21; wording [CHOSEN 2026-12-21]: it says "7 ngày liền", not "tuần", as the rule counts training weeks and the plan screen shows Monday–Sunday weeks). The plan stays on offer; the line stands on its card on the choice screen and in the review.
- All paces come from VDOT_now, never from the goal time.

**Minimums** [CHOSEN]:

| Goal | Block | Warn (plan still created) |
| --- | --- | --- |
| HM | km/week under the VDOT's minimum below, never under 10 | km/week < 20, or peak < 30 |
| FM | km/week < 20 (race dates under 12 weeks are already blocked, 7.2) | km/week < 40, or peak < 50, or 3 runs/week |

HM block by VDOT (owner 2026-12-14, 2026-12-21): the least km at which the long run of week 23 (25% of 85% of the runner's km) still lasts the 30-min E minimum; under it the plan would lose its E runs. It is 19 km at VDOT 30, 22 at 35, 24 at 40–45, 26 at 50, 29 at 55, 31 at 60, 36 at 70 and 40 at 85. So the "km/week < 20" warning shows only near VDOT 30.

No warning about a short long run and no "finish goal" label (owner 2026-12-20): they also showed on plans whose longest run is a quality session.

### 7.5 VDOT updates (R§7)

[DANIELS] Do not change training paces more often than every 3–4 weeks (Ch.10). Without a race, +1 VDOT at most every 4–6 weeks (VDOT O2 Q&A). Rules [CHOSEN]:

| Case | Action |
| --- | --- |
| New result gives a higher VDOT | Apply, max +2 per update, ≥ 3 weeks since the last change |
| "Bad conditions" ticked and VDOT is lower | Ignore the result, keep the current VDOT |
| Lower by ≤ 1 point | Keep the current VDOT (noise) |
| Lower by > 1 point | Lower to the new VDOT; ask about illness or time off |
| M2: no race, 4–6 weeks, ≥ 90% completion, no "hard" feel trend | Suggest +1; apply only on user confirm |
| M2: missed > 5 days in a row | Apply the Ch.9 detraining table if verified (section 15); otherwise suggest a re-test |

Owner 2026-12-17:

- The first VDOT counts as a change: a higher one waits 3 weeks after it. A lower one never waits.
- A result more than 12 weeks old, or not run after the result behind the current VDOT, cannot change the VDOT. So a result cut at +2 cannot be used again.
- Only a result that changes the VDOT is saved. The illness question is one line of text; no answer is stored.
- **Correction:** the newest VDOT entry can be corrected. The rules run again from the entry before it, on the day the wrong one was applied; the entry is replaced, or removed when the corrected result would not have changed the VDOT. The first entry takes the corrected VDOT directly. When another entry already counts the corrected result (saved on a second phone), the corrected entry is removed and the other one takes the VDOT just confirmed [CHOSEN 2026-12-21, not confirmed by the owner].
- A plan keeps the distances it was made with. When a correction changes the VDOT and the active plan, its race still ahead, was made at another one, the screen suggests making the plan again (owner 2026-12-21). When the race is less than 12 weeks away, too close for a new plan, it only says that the plan was made with the old VDOT [CHOSEN 2026-12-21, not confirmed by the owner].
- The day a VDOT applies is the runner's calendar day when they confirm it. It is stored, so a flight to another time zone does not move it.
- The same result counts once, however often or from however many phones it is saved.

The user always confirms. A session uses the latest VDOT applied on or before its date, or the first one if there is none: past sessions keep their paces, today's and later ones change. Training-block offsets (7.3) keep applying on top of it. There is no heat-correction formula (backlog).

### 7.6 Runs (M2)

Runs come from sync only; there is no manual log (owner 2026-12-17).

- Free runs on days without a session are allowed. They count toward the week's km and its percent (section 6), not toward adherence (section 12).
- A run that differs from the planned session still counts for that session.
- Two workouts of one run (a watch app and Strava, both writing to Apple Health) count once: they are the same run when they overlap by more than half of the shorter one, each from its start to its end, pauses included (start + duration when the end is not known). When one copy is more than twice as long as the other, the longer one stays, stored or not, and keeps the runner's answer (owner 2026-12-21). "Twice as long" is measured in km, not in time: a watch stopped late must not replace a complete run [CHOSEN 2026-12-21]. Otherwise a stored run stays; among new ones, keep the one with a heart rate, then the longer one. [CHOSEN, owner 2026-12-19]
- A run picked for a session of an earlier plan stays with that plan (7.2): its own screen says so and opens no session. A session of the new plan on that day lists it with the same text and "Xem chi tiết", but does not offer it. Its km count in the week.
- One run on a session's day belongs to that session by itself, on race day too. Several runs: none is tied until the runner picks one in the session detail. A run under 500 m is never tied by itself and does not stop another run from being tied; the runner can still pick it (owner 2026-12-21). A tap on the tied run releases it, and it is not tied again by itself. A run that gives its session to another pick is not released: left alone on that day, it is tied by itself again. A run that an app deletes and writes again keeps the runner's answer. One run per session. The app does not ask. [CHOSEN, owner 2026-12-20]
- The automatic tie is worked out when the data loads and is not stored, so a second run that day opens the choice again. Only the runner's own picks are in the database.
- A run deleted in Apple Health is deleted in PacePlan when Apple Health reports the deletion. Only runs from the active plan's first day on: an older one stays stored (owner 2026-12-20). A run that is only missing is never deleted: it could be a refused permission or a new phone. [CHOSEN, owner 2026-12-19]
- Week km = every run from Monday to Sunday, matched or free, without the race. The first week counts the stored runs from its Monday on, also those before the plan's first day; Apple Health is still read from the plan's first day only (owner 2026-12-21).
- Until a run is tied to the race, week km leaves out all runs of race day, released ones included: one of them may be the race. The same holds for the race of an earlier plan that was in use on its race day (owner 2026-12-21). The only run of that day is tied by itself to that race, not to a session of the new plan; the runner can still pick it for that session [CHOSEN 2026-12-21].
- Open: 7.7–7.9 use the runner's feel and "bad conditions", which Apple Health does not give. The evaluation plan decides how to get them; `run_logs.feel` is optional in the database (owner 2026-12-19).

### 7.7 Session evaluation, M2 (R§11)

All thresholds below are [CHOSEN], anchored on Daniels' zone definitions (Ch.4).

- Average pace is used only for continuous sessions: E, L, M, tempo T.
- I, R and cruise intervals are scored by **completion % and feel only** (no laps; lap scoring is in the backlog).
- `deviation = actual pace − target pace` (s/km, negative = faster):

| Zone | On target | Too fast | Too slow |
| --- | --- | --- | --- |
| E / L | inside E range, or ≤ 30 s slower than its slow end | > 5 s faster than its fast end | > 30 s slower (noted, not penalized) |
| M | −5 … +8 s | < −5 s | > +8 s |
| T | −3 … +5 s | < −3 s | > +5 s |

- "Bad conditions" ticked: widen the "too slow" bound by 3% of pace for E, M, T.
- Completion vs planned km: ≥ 90% done, 70–89% partial, < 70% not done. For a Q, fast portion < 80% counts as a missed Q.
- E or L "too fast" ≥ 2 times in 7 days → note: "running easy days faster than Daniels prescribes adds fatigue, not benefit". [DANIELS Ch.4 for the reasoning]

### 7.8 Heart rate, M2 (R§12)

HR is a secondary warning signal only, never a pass/fail score. Zones [DANIELS Ch.4]: E 65–79%, M 80–90%, T 88–92%, I 98–100% HRmax.

- HRmax source, in order: user-entered HRmax (high confidence) → highest HR in a 5K–10K race + 3–5 bpm (medium) → Tanaka `208 − 0.7 × age` [OTHER] (low). No source → HRmax-based warnings are off.
- Warn when an E/L run averages > 82% HRmax (> 85% if low confidence). No HR checks for I and R.
- Self-comparison, always on: average HR on E runs at similar pace ≥ 7 bpm above the 4-week average on 2 E runs in a row → "accumulated fatigue or getting sick" flag. A drop of ≥ 5 bpm over 4–6 weeks → "fitness improving" flag.

### 7.9 Plan feasibility, M2 (R§13)

Computed over the last 3 weeks (week 0 excluded). [CHOSEN unless noted] Completion = km run ÷ km of the planned sessions, not the planned week km (owner 2026-12-16).

| Signal | Threshold | Action |
| --- | --- | --- |
| Completion | < 80% | Gentle note; next week's km stays flat |
| Completion | < 65%, or < 80% two windows in a row | "Goal may be out of reach"; suggest lowering the goal or recreating the plan |
| Missed or failed Q | ≥ 2 in 3 weeks, or ≥ 30% of the phase's Qs | "Goal may be out of reach" + suggest a VDOT re-test |
| Q "too slow" | 2 in a row, same zone | Suggest re-test (VDOT may be too high) |
| "Hard" on E runs | ≥ 3 in 14 days | Ask about sleep, illness, heat; suggest −10–20% km for one week |
| "Hard" + HR flag | together | Suggest rest or E only for 3–5 days first |
| Q "too fast" + "easy" + stable HR | ≥ 3 Qs in 3–4 weeks | Suggest a test; never raise paces automatically |
| Missed days | > 5 in a row | See 7.5; push quality back one week |

- Each warning shows at most once every 7 days.
- No re-test suggestion within 3 weeks of the last VDOT change [DANIELS Ch.10], unless > 5 days were missed.
- The app never changes the plan by itself; it suggests, and the user confirms.

### 7.10 Safety and legal

- Disclaimer with a required checkbox **every time** a plan is created; store the acceptance time.
- Do not use the "VDOT" name or logo as branding; the app says "based on the Jack Daniels method".
- Account deletion is immediate and permanent, including all data, after a confirmation screen. An account that signs in with Apple first sees Apple's sheet, so the server can revoke the Apple token; closing the sheet deletes nothing, and a failure at Apple does not stop the deletion (owner 2026-12-22).
- The optional runner-profile fields (sex, weight, height, birth year) are health and personal data: the App Store privacy label lists them, they are never sent to analytics (section 10), and they live in a `profiles` table with owner-only RLS (owner 2026-12-14).
- The privacy manifest and the App Store label declare the profile picture of a Google sign-in: linked to the account, for app functionality, no tracking (owner 2026-12-21).
- No copy of the runners' data is to be kept. A dump by hand is deleted within 30 days [CHOSEN], as the privacy page says ("Lưu trong bao lâu") (owner 2026-12-21, no number given).

## 8. Run data sources

- **M1:** none.
- **M2: Apple HealthKit.** It reads running workouts: distance, duration, start and end time, average HR. Garmin, COROS and Apple Watch all sync to Apple Health. No km splits (backlog).
  - Matching: the only run of a session's day is tied to it; with several the runner picks one (7.6). Other runs are free runs.
  - First connection in the middle of a plan: read runs from the plan's first day (owner 2026-12-19).
  - When: when the app opens, when it returns to the front, and with a button. No background sync (owner 2026-12-19).
  - "Đồng bộ ngay" reads everything again from the plan's first day, and the deletions since the last sync; automatic syncs read only what changed.
  - A return to the front while a sync runs is not lost: one more sync follows.
  - iOS never says that access is off. When a sync that read everything finds no run, the Apple Health screen says where to look, also when runs are stored.
  - After race day new runs are not stored until the next plan. Today and the Apple Health screen say so.
  - A connection belongs to one phone: a phone restored from a backup asks again.
  - No manual fallback (owner 2026-12-17).
- **Strava: not used.** The Strava API Policy (effective 2026-06-01) forbids putting Strava data in an LLM context window (§5.3) and caps storage at 7 days (§6.2, §6.4). Per-user analysis is a gray area (§5.4). Revisit only if Strava confirms in writing that a stored training log and per-user evaluation are allowed (section 13).

## 9. AI coach (M2, step 9)

- **Opt-in only**, behind a consent screen. AI receives **summaries computed by core**, never raw HealthKit samples. Check App Review Guideline 5.1.3 before building.
- Model: Claude, called from a Supabase Edge Function; the API key stays on the server. Limit: 10 requests per user per day.
- **9a Explanation:** the LLM turns core results (evaluation, feasibility) into text. It never computes paces or invents training rules.
- **9b Agent:** tools are `packages/core` functions (read plan, read logs, VDOT, evaluation, feasibility, propose a session move). The agent only **proposes**; every proposal passes core validation (7.3: 1 session/day, volume caps, quality limits), then the user accepts or rejects.
  - It may only move a session to another day, never change its size: the steps stay those of the plan. Which moves are refused (days between hard sessions, days before the race) is decided with M2 (owner 2026-12-21).
  - It may read the plan, logs, VDOT and evaluations, never account data or email.
  - It answers about running training only. Medical or injury questions get a fixed reply: see a doctor or physio.
  - No chat history stored on the server; the session lives on the device only.
- **9c Evals:** scenario tests that measure correct answers and correct tool calls. The tool list and scenarios are designed when M2 starts.

## 10. Technical

- **App:** Expo (React Native, TypeScript, Expo Router). HealthKit through our own read-only native module with its config plugin, `apps/mobile/modules/health-runs` (needs a development build).
- **Backend:** Supabase (Postgres, Auth, RLS). Each user reads and writes only their own data. Edge Functions: account deletion, later the AI coach.
- **Requests:** one request ends after 15 s without an answer, and so does a whole load; the screen then offers "Thử lại". A data request that the server refuses with 401 gets a fresh token and is sent once more. A failed reload keeps the data already on screen, except after a saved plan, result or profile: then the screen shows the load error with "Thử lại", since the old data is known to be wrong. The app reads the account again when it comes back to the front after 5 minutes or more; an open form keeps what was typed.
- **Signing out** removes the session from the phone at once, also without a network. When a write is refused because its account no longer exists (deleted on another phone), the app signs out and says so.
- **Core:** `packages/core`, pure TypeScript, no UI or Supabase. VDOT, paces, plan generation, evaluation, feasibility, proposal validation, `rules.ts`. Tests first.
- **Tests:** core unit tests, component tests, Maestro E2E.
- **Release:** EAS Build, EAS Update (OTA), TestFlight. The app looks for an update at launch, and when it comes back to the front an hour or more after the last look; it downloads in the background and asks on Today, never with a popup (owner 2026-12-20). An update nobody taps runs at the next launch.
- **Monitoring:** Sentry for errors, PostHog for events. PostHog events never carry health data.
- **UI design:**
  - The look comes from the owner's reference screens, recorded with the decisions and tokens in `docs/design-system/pace-plan/UI-RULES.md`. Skill `ui-ux-pro-max` (CLI 2.15.0, `.claude/skills/ui-ux-pro-max`) is used to look up UX rules and to run its pre-delivery checklist. Other UI skills run only when asked.
  - `docs/design-system/pace-plan/MASTER.md` (generated by the skill) is kept as a record; UI-RULES.md wins where they differ.
  - Every screen passes the skill's pre-delivery checklist before it is done.
  - Styling: Unistyles 3 (`react-native-unistyles`): one typed dark theme, variants for core components. No UI kit. Needs a development build (no Expo Go).
  - Code structure: screen = UI + `use<Name>Screen` hook + `.styles.ts`; shared core components in `apps/mobile/src/components/`. Rules in CLAUDE.md, "UI code structure".
  - Strings: i18next + react-i18next with one locale, `vi` (`apps/mobile/src/i18n/vi.ts`), keys and `{{params}}` type-checked (`as const`). Other languages stay in the backlog. The app declares Vietnamese as its only language to iOS (owner 2026-12-21).
  - Dark mode only. Font: Bai Jamjuree for text (embedded at build time), numbers use `tabular-nums`; big numbers and their units use DIN Condensed (ships with iOS).
  - Action buttons are pinned at the bottom of the screen, outside the scrolling content (as in the reference screens); UI-RULES.md lists the exceptions.
  - Navigation: signed out, the Pace calculator is a single screen without a tab bar. The bottom tabs appear after sign-in (owner 2026-12-11).
  - Tone: compact, data-first. One brand color (lime) for the primary action and the current selection; otherwise color is for zones.
  - Zone colors: the letter E/M/T/I/R always shows next to its color. Contrast 4.5:1 or better; zones are told apart without color vision.

## 11. Milestones

| When | Work |
| --- | --- |
| 08–11/12 | Repo, CLAUDE.md, spec v0.2, research |
| 12–14/12 | Expo, lint, type-check, CI, Supabase project; book check done 2026-12-14 (design `docs/superpowers/specs/2026-12-14-daniels-book-alignment-design.md`) |
| 15–19/12 | Fixtures; core VDOT and paces; Pace screen and calculator |
| 22–26/12 | Core plan generator; schema and RLS (needs approval); login; Apple Developer account |
| 29/12–02/01 | Create-plan flow, Plan and Today screens, Profile, reading pages, VDOT update, account deletion, disclaimer |
| 05–09/01 | EAS build, TestFlight, Maestro E2E, Sentry, PostHog, runner interviews during onboarding |
| ~10/01 | **M1 done.** Invite 5–10 beta users |
| 12–23/01 | HealthKit sync and matching; core evaluation and feasibility |
| 26/01–06/02 | AI coach 9a → 9b → 9c |
| ~10/02 | **M2 done** |

If M1 runs late: reduce the Plan screen to a simple list; never reduce pace accuracy.

Status 2026-12-21: steps 1–7 of section 5 are built. The owner chose the book scope over the dates (2026-12-14), so the dates above shift. Still open for step 7: the checks on a real phone with runs from a watch (`docs/release.md`, "The first release with Apple Health"). Step 8 (run evaluation and feasibility) is not started. Status by plan: the roadmap table in `docs/superpowers/plans/2026-12-11-pace-plan-roadmap-and-foundation.md`.

## 12. Metrics

First 2 weeks of beta (from ~2027-01-10):

| Metric | How | Target |
| --- | --- | --- |
| Activation | Invited users who created a plan | ≥ 8/10 |
| Return | Users who opened the app on ≥ 3 different days | ≥ 5 |
| Pace trust | "Yes" to "do the app's paces feel right to you?" | ≥ 80% |
| Critical bugs | Crashes, or a pace that disagrees with the reference | 0 pace bugs |

M2:

| Metric | How | Target |
| --- | --- | --- |
| Auto-match | Synced runs matched to a session without a correction | ≥ 70% |
| Adherence | Planned sessions that got a synced run | ≥ 60% |
| Agent evals | Share of eval scenarios passed | Tracked per change |
| LLM cost | Cost per user per week | Tracked |

PostHog events: `app_opened`, `plan_created`, `vdot_updated`, `health_synced`, `session_matched`; with step 9 also `ai_opt_in`, `agent_suggestion_accepted`.

During beta onboarding: a 15-minute talk with 3–5 runners about why they drop online plans and what they record runs with (watch brand, Strava, Apple Health).

## 13. Backlog

| Item | Why not now | Revisit when |
| --- | --- | --- |
| Strava | API Policy blocks AI use and long storage (section 8) | Strava confirms in writing that a stored log and per-user evaluation are allowed, or many users lack Apple Health |
| Push workouts to Garmin/COROS | Partner program review takes weeks | Users stay past 4 weeks |
| Auto-adjust plan on missed sessions | Many cases, easy to get wrong | M2 agent proposals prove reliable |
| Heat/humidity pace adjustment | No formula in Daniels (Ch.6 has no code-ready rule) | First candidate to differentiate |
| Km splits / lap scoring from HealthKit | Must derive from route or distance samples | M2 done |
| Groups, leaderboards, coach assigns | A different product | Know if the community trains together |
| Miles, payments, push notifications, full offline, multi-language, Android | Not needed to validate | After beta |
| User-added races inside a plan (book profile question 8) | Needs its own screens; core keeps the book's race rule ready (7.3) | After M1 |
| Training surface (road, grass, track, treadmill) | No plan rule in the book uses it | A rule needs it |
| Altitude pace adjustment (book p371–372) | Few users train at altitude | Users ask |
| Join split runs (one session, several runs) | One run per session; the database says the same | Runners ask |

## 14. Risks

| Risk | Mitigation |
| --- | --- |
| V.O2 already does this, with watch sync | Vietnamese, free, Vietnamese races; AI coach grounded on core rules |
| Paces differ from familiar tables | 2 s/km tests against vdoto2.com; shown as estimates |
| M1 has no run data, so the beta cannot measure adherence | Sync is the first step of M2 |
| User does not use Apple Health: they cannot add runs | If common, revisit Strava |
| Plan causes injury | Book rules: staircase, peak caps, long-run caps, quality limits, minimums; disclaimer |
| LLM invents training rules or wrong paces | Agent only calls core tools; proposals validated by core and accepted by the user; evals |
| LLM cost | 10 requests/user/day; track cost per user |
| M2 too big | Cut 9c, then 9b |
| Scope creep | Anything outside the current milestone's steps goes to the backlog |

## 15. Open items

- [x] Book check (2026-12-14): M limit 110 min / 29 km confirmed (p354); split T replaced by the p354 T rules; ≥ 80% easy removed (not in the book).
- [ ] Ch.9 detraining table (for M2). If not available, drop that rule and suggest a re-test instead.
- [ ] Read App Review Guideline 5.1.3 (health data) before step 9.
- [ ] Design agent tools and eval scenarios at the start of M2.
- [x] Schema for disclaimer acceptance time and "bad conditions" (Plan 2b, D3). `profiles` table (name, birth year, sex, weight, height) approved 2026-12-14, lands with Plan 3a.
- [x] Schema for HealthKit workout IDs (Plan 5, D3).
- [ ] Schema for HRmax (M2). Needs approval before migration.
