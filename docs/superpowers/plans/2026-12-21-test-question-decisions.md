# Owner decisions on the open questions of the full app test

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** built 2026-12-21 (what was built differently: last section). The answers are the owner's (2026-12-21: option A for all 36 questions). This plan of how to build them was approved the same day, with a commit after each task.

**Goal:** the app and the spec follow the 36 answers.

**Architecture:** most answers are rules in `packages/core`; the rest are what the week, the runs and the texts show. No database change.

**Tech Stack:** as today. No new dependency.

**Spec:** `docs/spec.md`. Findings with places and numbers: `.superpowers/qa/findings.md` (owner's Mac only), by the ids below.

**Order:** between the tasks of `2026-12-21-fix-test-findings.md`: Q1–Q3 after its Task 3, Q4–Q5 after its Task 7, before its texts (Task 8). B2 (question 1) is built in its Task 2.

## Global Constraints

- The constraints of `2026-12-21-fix-test-findings.md` hold: tests first, core thresholds in `rules.ts` with their label (here `[CHOSEN; owner 2026-12-21]` unless a book page is given), commit per reviewed task, no push.
- A stored plan does not change.
- Every core task compares the offered marathon plans, the default plan, the runs per week and the fast km before and after, on one grid of all race weekdays and long-run days. **An offered plan that disappears, or a default that changes outside question 3, stops the task:** the owner sees the numbers first.

## Review Focus

1. A race on Sunday with a Saturday long run, the most common pair that changes (Q1): last big session, taper, no two big days in a row.
2. A plan made today, in the middle of a week, with 3 runs (Q1): first seven days.
3. Race day with a warm-up, the race and a cool-down, before and after an answer (Q4).
4. A stored short copy of a run with the runner's answer, then the long copy arrives (Q4): the answer stays, one run.
5. A runner whose week km comes from before the plan began (Q4): week total and percent agree.

---

### Task Q1: Marathon weeks in the book's order

**Files:** `packages/core/src/plan/fm/{generate,basic,final18Tables}.ts`, `plan/{validate,limits,fill}.ts`, `plan/hm/generate.ts`, `rules.ts`; tests beside them; `docs/spec.md` 7.3.

| Question | Rule |
| --- | --- |
| 2 (A99, A97, B36, B37) | Marathon book weeks lie on one line of dates, as the half marathon's since Plan 2g. The last Q1 (book week 2) is on the runner's long-run day, the last one at least 14 days before the race; earlier book weeks count back from it in whole weeks; race week counts back from the race. Within a week the sessions keep the printed order and distances in days. Basic: A–E in order. With the long run on the race's weekday nothing changes |
| 5 (B41) | A long or quality session on the day the plan is made becomes an E day (marathon and half marathon) |
| 6 (B40) | A first week of 4–6 days holds `round(runs × days / 7)` runs, never fewer than its Q sessions (as week 0 today). Basic is not affected |
| 18 (B38) | No code: spec 7.3 says that weeks 21 and 22 of the half marathon may be up to 12 days apart |
| 19 (B39) | Half marathon with 3–4 runs: no two runs on consecutive days in race week, as `BASIC.raceWeekKeepFew` |

- [ ] Red tests: all 49 weekday pairs keep the printed order in every marathon plan; Sunday race + Saturday long run has its last big session 15 days before the race and no two sessions over 90 min on consecutive days; the pair Sunday + Sunday is identical to the plan before this task except for questions 5 and 6.
- [ ] Implement; run `weekdayGrid`, the wide grids of `printedWeeks` and `sweep` in parallel; compare as the Global Constraints say.
- [ ] Commit `feat(core): keep the book's order of marathon sessions for every race day` and `feat(core): start a plan gently`.

### Task Q2: Volume and sizes

**Files:** `plan/fm/{generate,final18Tables,sessions,cycle5}.ts`, `plan/{limits,fill,templates}.ts`, `paces.ts`, `rules.ts`; tests beside them; `docs/spec.md` 7.1, 7.3, 7.4.

| Question | Rule |
| --- | --- |
| 7 (A96) | P is the longest week the runner really runs [DANIELS p320]: the highest staircase level among the weeks with the table's largest fraction. The band is the one that holds this P; if two bands answer, the lower one |
| 8 (A98) | Final 18 by time: the last two full weeks budget 0.7 and 0.65 of P, as the km table (`FM_FINAL18.fractions`) |
| 9 (B33) | Marathon week without a long run: an E run is at most the long run that week would allow, at least the 30-min minimum (the half marathon's rule) |
| 10 (A45) | The 150 min cap of the marathon long run holds below 64 km a week too |
| 11 (A95) | 5-week cycle: T reps rest 1 min per 5 min of the rep, whole minutes (`tRestS`); R keeps its 400 m jog and spec 7.3 says so |
| 12 (B28) | Final 18 by time: M + T sessions start at M, as printed |
| 13 (B29) | Final 18 by time: 15 min of I is 5 × 3 min |
| 14 (B30) | I and R below VDOT 30 follow Table 5.3 within 2 s/km at 27, 28 and 29, continuous up to 30 |
| 15 (A103), 16 (A46, A100), 17 (A101, A102) | No code: spec 7.3 and 7.4 say what the app does: the half marathon block by VDOT (19–36 km), reps at the printed length at a low VDOT, combined sessions and the week-22 M run under a 48 km peak |

- [ ] One red test per rule, then the rule, comparing after each of 7, 8 and 9 alone. Question 7 makes weeks smaller, so it can hide "Hai buổi chính mỗi tuần" at 40–50 km a week: then stop, as the Global Constraints say.
- [ ] Commit `fix(core): size marathon weeks from the longest week run`, `fix(core): follow the printed cells of Final 18 by time`, `fix(core): use Table 5.3 below VDOT 30`, `docs: state the half marathon rules the app follows`.

### Task Q3: Suggested plan and its warning

**Files:** `plan/fm/suggest.ts`, `plan/goal.ts`, `rules.ts`; `screens/plan-choice`, `vi.ts`; tests beside them.

| Question | Rule |
| --- | --- |
| 3 (B35) | From 60 km a week, with fast workouts and 4–5 steady weeks, the default is the 4-week cycle when it is offered, at any number of weeks. Under 4 weeks or no answer stays Basic. New `pickedBy: 'steady'`, reason "Bạn đã chạy đều từ 4 tuần" |
| 4 (B34) | An offered plan with a full week of fewer than 3 runs shows: "Có tuần chỉ còn 2 buổi, vì hai bài chính đã chiếm gần hết số km của tuần." On the choice screen and the review |

- [ ] Red tests: 60, 80 and 120 km with each steady-weeks answer at 12, 18 and 26 weeks; the warning at 40, 50 and 60 km.
- [ ] Commit `feat: suggest the 4-week cycle to steady runners` and `feat: warn about weeks with two runs`.

### Task Q4: Runs in the week

**Files:** `packages/core/src/{runs,rules}.ts`; `src/data/{planApi,planWeeks.logic,HealthSyncProvider,health}.ts(x)`; `screens/{today,plan,session}`; `vi.ts`; tests beside them.

| Question | Rule |
| --- | --- |
| 25 (B45, B44) | Runs of race day stay out of the week km until one is tied to the race, released ones included. The race of an archived plan stays out too |
| 26 (B48) | Stored runs are loaded from the Monday of the plan's first week, and count in that week. Apple Health is still read from the plan's first day only, as the consent text says |
| 27 (B47) | A day shows the km of all its runs. The check mark stays for a session with its run tied |
| 28 (B46) | A past or current day without a session but with runs opens the session screen of that day with its run list; a tap opens the run. On a session day each run has a "Xem chi tiết" button beside the choice |
| 29 (B49) | The planned km of the percent leave out optional sessions; free runs still count as km run |
| 30 (A106) | When the last sync failed, Today shows "Chưa đồng bộ được với Apple Health." and opens Apple Health on tap |
| 31 (A107) | Two copies of one run: when one is more than twice as long as the other, the longer one stays, stored or not, and keeps the runner's answer. Otherwise as today |
| 32 (A108) | A run under 500 m is never tied by itself and does not stop another run from being tied; the runner can still pick it |
| 33 (A109) | Apple Health screen: "Buổi chạy không có quãng đường, ví dụ trên máy chạy bộ, sẽ không được đồng bộ." |

- [ ] Red tests in `runs.test.ts`, `planWeeks.logic.test.ts` and `runsOnScreens`; then the rules.
- [ ] Commit `feat(core): choose the right copy of a run`, `fix(mobile): count and show every run of the week`, `feat(mobile): say on Today that a sync failed`.

### Task Q5: VDOT hints, privacy, spec

**Files:** `screens/{new-result,create-plan,runner-profile}`, `vi.ts`, `content/pages.ts`, `app.json`, `docs/{spec,release}.md`; tests beside them.

| Question | Rule |
| --- | --- |
| 21 (B43) | Correcting a result while a plan is active adds: "Giáo án hiện tại được tính theo VDOT cũ. Nên tạo lại giáo án để cự ly khớp với VDOT mới." |
| 22 (A110) | The goal step shows the existing 6-week or 12-week warning when the saved result is that old |
| 24 (A104) | "6 tuần qua bạn có tập chạy nhanh không (tempo, interval, biến tốc)?" |
| 34 (A66) | The privacy list adds Apple's id of the run and which session it is tied to |
| 35 (A105) | The owner keeps no copy of runners' data. `docs/release.md`: before a hand-made dump, the privacy page gets its deletion time |
| 36 (A111) | The privacy manifest declares the profile picture (linked to the account, no tracking, app functionality). The App Store label is the owner's step |
| 20 (B31, B32) | Spec 9b: the coach may only move sessions, not change their size. The rules for moves come with M2 |
| 23 (B42) | Nothing is shown to runners with an older plan; the spec says so |

- [ ] Red tests for 21, 22 and 24; `texts.test.ts` for the rest. The owner sees the privacy wording together with that of A2.
- [ ] Commit `feat(mobile): say when a plan or a result is out of date`, `docs(privacy): name the run id and the profile picture`.

## Not in this plan

Any change for runners' stored plans, coach rules (M2), and the App Store label.

## Built differently

- **Question 2:** in Final 18 the first printed session of a week is on the long-run day, also for a Sunday race with a Sunday long run, so the L of weeks 3 and 8 (by km) and 10 and 12 (by time) falls 3 days after it. The check that hides a plan as too big counts the sessions of a book week, not of a calendar week; the plan check has more room where the calendar cuts two book weeks together (4 km, 5-week cycle 7 km). Not confirmed by the owner.
- **Question 4:** the sentence becomes "Có đợt 7 ngày chỉ có 2 buổi, vì hai bài chính đã chiếm gần hết số km của 7 ngày đó.", because training weeks are not the Monday–Sunday weeks on screen.
- **Question 7:** P, the longest week really run, picks the band, but the fractions still multiply the staircase peak. Multiplying P took plans away from runners at 40–60 km a week. So the taper of these runners is as small as before: open for the owner (spec 7.3).
- **Question 13:** the 3-minute I reps of Final 18 by time get a 3-minute jog, not 2 (book p369).
- **Question 21:** with a race less than 12 weeks away only the first sentence shows, as a new plan is not possible any more.
- **Question 31:** "twice as long" is measured in km, not in time, so that a watch stopped late does not replace a complete run.
- **Question 35:** the page names a deletion time of 30 days for a copy made by hand [CHOSEN].
