# PacePlan: Product Spec (v0.2)

Updated: 2026-12-11. v0.1 (2026-12-08) was in Vietnamese; this version is in English. UI strings stay Vietnamese.

Training-rule sources: `docs/research/daniels-rules.md` (section numbers below are written "R§n"). Every rule in section 7 carries a label:

- **[DANIELS]**: from *Daniels' Running Formula*, 4th ed.
- **[OTHER]**: from other research, not Daniels.
- **[CHOSEN]**: our own product rule. It may change, but only by editing the spec first.

## 1. Overview

PacePlan is an iPhone app for self-coached amateur runners preparing for a half (HM) or full marathon (FM) with the Jack Daniels method. The user enters a recent result, the app computes VDOT, shows paces for five zones (E/M/T/I/R), generates a plan to race day, and records each run. When fitness changes, paces update.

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

### M1: full flow, manual logging (until ~2027-01-10)

1. **VDOT calculator, no login.** Enter distance (5K, 10K, HM, FM or custom) and time. Show VDOT and the five zone paces.
2. **Login** with Google or Apple, no email login (owner 2026-12-12; Apple is required by App Store Guideline 4.8 when Google is offered, owner 2026-12-11), only when the user taps "Create plan". The result entered in step 1 carries into the plan flow.
3. **View VDOT and paces:** E, M, T, I, R in min/km and km/h, each with one sentence on what it is for.
4. **Create plan:** goal distance (HM/FM), race date (8–20 weeks out), goal time, runs per week (3–6), long-run day, current km/week, longest run in the last 30 days (km; owner 2026-12-11, feeds the long-run caps in 7.3), "I can run 5K without stopping" (yes/no), disclaimer checkbox. The app generates the plan by week.
5. **Log a run:** mark done, distance, duration, feel (easy / ok / hard), "bad conditions" checkbox (heat, hills, wind, sick), notes.
6. **Update VDOT:** from a new result (Pace screen, or the mid-plan test session's log). The app proposes a new VDOT; on confirm, paces of future sessions change.

### M2: sync, evaluation, AI (until ~2027-02-10)

7. **Apple Health sync** (section 8).
8. **Session evaluation and plan feasibility:** computed in `packages/core` (7.7–7.9), shown as labels.
9. **AI coach** (section 9), built in this order: (a) explanation, (b) agent with tools, (c) evals.

If M2 runs late, cut 9c first, then 9b. Steps 7 and 8 stay.

## 6. Screens

| Screen | Content | Notes |
| --- | --- | --- |
| Today | Today's session, target paces, log button; static heat note ("above 28°C, run by effort, not pace") | Opens the app |
| Plan | Weeks Mon–Sun, completion % per week | No drag-to-reschedule |
| Pace | Current VDOT, 5-zone table (min/km and km/h), VDOT history, "Enter new result" | Calculator works without login |
| Profile | Goal, runs/week, delete account. M2: age and HRmax (optional), AI opt-in | Account deletion is required by the App Store |
| Coach (M2) | AI chat, streaming answers, agent suggestions to accept/reject | Only after AI opt-in |

Km only. UI in Vietnamese; all strings live in one file. Zone letters stay E/M/T/I/R; pace is written `5:12/km`.

## 7. Business rules

All thresholds live in one file, `packages/core/src/rules.ts`. Each constant has a comment with its label (`[DANIELS Ch.x]`, `[OTHER]`, `[CHOSEN]`). The values are not user-editable and there is no remote config.

### 7.1 VDOT

Daniels–Gilbert formula, v = velocity (m/min), t = time (min):

```
VO2      = -4.60 + 0.182258 * v + 0.000104 * v^2
%VO2max  = 0.8 + 0.1894393 * e^(-0.012778 * t) + 0.2989558 * e^(-0.1932605 * t)
VDOT     = VO2 / %VO2max
```

- Reference: the official calculator at vdoto2.com. Test fixtures record the date they were captured.
- Fixtures: 10–15 results (5K, 10K, HM, FM) plus a pace set at VDOT ~52. Max error 2 s/km, checked for fixtures inside the accepted VDOT range (7.2).
- The app states that VDOT and paces are estimates.

### 7.2 Inputs and validation

- Custom distance: 1500 m to 42.195 km. Duration: 3.5 min to 6 h.
- The result's VDOT must be 39 to 85 (both included); otherwise the result is rejected. The minimum is 25 once the low-VDOT pace rule is checked in the book; until then results below 39 are blocked. A blocked result shows a message only (no 5K time-trial guide), saying the app does not support this result yet (owner 2026-12-11).
- Result age: up to 6 weeks is normal. 6–12 weeks: accepted with a warning that paces may be off. Older or no result: show a 5K time-trial guide; the calculator still works.
- "Can run 5K without stopping" = no → plan creation is blocked. A 1500 m result does not count as proof.
- Race date: 8–20 weeks out.
- Create-plan bounds [CHOSEN, owner 2026-12-13, D2v]: current km/week 0–200; longest run in the last 30 days 5–50 km and at most the current km/week. 5 km matches "can run 5K without stopping"; below it the 110% long-run cap never grows past the 0.5 km rounding.
- One active plan per user. Creating a new plan archives the active one; an archived plan and its sessions are kept, read-only. Logged runs are kept, tied to their date; a run logged against a session still points to it after the plan is archived. [CHOSEN, owner 2026-12-12, D3; confirmed 2026-12-13]

### 7.3 Plan generation (R§1–6, R§10)

**Weeks.** Weeks run Mon–Sun, counted back from the week that contains race day; race day is the last day of week N. If fewer than 4 days remain before the first Monday, they form **week 0**: E only (strides after 2 E days), no quality, no long run, km = current km/week × days / 7. Week 0 is not counted in N. If 4 or more days remain, they are week 1 of Phase I, with the long run capped at the user's recent longest run. [DANIELS Ch.10 for "base only"; rest CHOSEN]

**Phases.** [DANIELS Ch.10, Fig. 10.2] Each of the 24 weeks of an ideal season has a priority number; take numbers 1..N and count them per phase. Phases always run I → II → III → IV.

| Phase | Priority numbers |
| --- | --- |
| I Base | 1, 2, 3, 13, 21, 23 |
| II Early quality | 10, 11, 12, 18, 19, 20 |
| III Transition quality | 7, 8, 9, 14, 15, 16 |
| IV Final quality (incl. taper) | 4, 5, 6, 17, 22, 24 |

A single Phase II week merges into Phase III. Results:

| N | I | II | III | IV | Taper HM | Taper FM |
| --- | --- | --- | --- | --- | --- | --- |
| 8 | 3 | 0 | 2 | 3 | 1 | 1 |
| 10 | 3 | 0 | 4 | 3 | 1 | 2 |
| 12 | 3 | 3 | 3 | 3 | 1 | 2 |
| 14 | 4 | 3 | 4 | 3 | 1 | 2 |
| 16 | 4 | 3 | 6 | 3 | 1 | 2 |
| 18 | 4 | 4 | 6 | 4 | 1 | 2 |
| 20 | 4 | 6 | 6 | 4 | 2 | 3 |

Taper weeks are cut from the end of Phase IV. [CHOSEN]

- Low base [CHOSEN]: if current km/week < 50% of the runs/week peak cap (45/65/85/110 km; owner 2026-12-12: the staircase peak is never 2× current km), move weeks from II (then III, keeping III ≥ 2) into I until I ≥ 4 (HM) or ≥ 6 (FM).
- Phase content [DANIELS Ch.10]: I = E + long run, strides 3×/week if I > 3 weeks. II = mainly R. III = mainly I, plus T. IV = mainly T, plus M for FM, less I.

**Weekly volume.** [DANIELS Ch.2/4 for the staircase; rest CHOSEN]

- Staircase: one step every 3 weeks, `step = min(1.6 km × runs_per_week, 16 km, 10% × previous level)`.
- 10% rule: a week's km ≤ 110% of the **highest week of the previous 3 weeks**, not just the week before.
- Peak = staircase result through Phases I–III, capped by runs/week: 3 → 45 km, 4 → 65, 5 → 85, 6 → 110. The peak falls in the last 2–3 weeks of III and the start of IV.
- Recovery week [DANIELS Ch.16]: every 4th week has no quality sessions; km stays the same.
- Taper, % of peak week, race excluded:

| Week before race | FM | HM |
| --- | --- | --- |
| −3 (3-week taper) | 85% | — |
| −2 | 75% | 85% (2-week taper) |
| −1 (race week) | 50% | 60% |

**Long run.** [DANIELS Ch.4]

- km/week < 64: ≤ 30% of week. km/week ≥ 64: ≤ min(25% of week, 150 min).
- The time cap uses the slow end of the E range. Slow runners may top out at 20–22 km; that is intended.
- [OTHER, Frandsen et al. BJSM 2025] Long run ≤ 110% of the longest run in the previous 30 days.
- M segments in the long run: FM from Phase III, growing through Phase IV, within the M limit [DANIELS Ch.16 for the 2Q shape; timing CHOSEN]. HM: long run stays E; from Phase IV it may finish with 2 × 10 min T, within the T limit. [CHOSEN]

**Quality limits per session** (fast portion only, excluding warm-up and cool-down). [DANIELS Ch.4]

| Zone | Limit | Rep length | Recovery |
| --- | --- | --- | --- |
| M | ≤ min(20% week, 29 km, 110 min) ⚠ | continuous or 2–3 segments | — |
| T | ≤ 10% week | ~20 min continuous; split up to ~30 min ⚠ | ~1 min per 5 min |
| I | ≤ min(8% week, 10 km) | 3–5 min | jog ≤ rep time |
| R | ≤ min(5% week, 8 km) | ≤ ~2 min | full recovery |

- At least 80% of weekly volume is easy (E + M). ⚠
- Limits use **that week's** km, not the peak. [CHOSEN]
- Floors [CHOSEN]: T ≥ 3 km, I ≥ 2.4 km, R ≥ 1.6 km. Below the floor, replace the session with E + strides.

⚠ = must be checked against the book before the plan generator ships (section 15).

**Quality sessions per week.** Max 2 Q per week, none in Phase I. [DANIELS Ch.10/16] Split by runs/week [CHOSEN]:

| Runs/week | I | II | III | IV | Taper |
| --- | --- | --- | --- | --- | --- |
| 3 | 0 | 1 | 1 | 1 | 1 short |
| 4 | 0 | 1 | 2 | 2 | 1 short |
| 5–6 | 0 | 2 | 2 | 2 | 1–2 short |

- FM from Phase III: the long run with M counts as one Q. With 3 runs/week, a long run with M is the only Q.
- An E run is never longer than that week's long run (weeks without one: the last long run; week 0: the longest recent run). The excess km are not run; week km stays the planned km the limits use. If the shorter week pushes T/I/R over 20%, the HM long-run T goes first, then the last Q loses reps. [CHOSEN, owner 2026-12-11]
- Race before Sunday: the 7 days before the race are race week too: no long run, Qs there become E runs of race-week size, the short Q sits at race − 4 days. [CHOSEN, owner 2026-12-11] Every E run in the 7 days before the goal race is at most race-week size (race-week km / runs per week, ≥ 3 km). [CHOSEN, owner 2026-12-12] The mid-plan test is not a goal race: its week follows the test rules only (owner 2026-12-13).
- Scheduling [CHOSEN]: at least 1 E or rest day between two Qs, and between a Q and the long run. Q2 sits 2–3 days from the long run. No R or I the day before the long run. Max 1 session per day.

**Mid-plan test.** [DANIELS Ch.10/15 for races in Phases I–III and recovery; rest CHOSEN]

| Goal | Test distance | Week |
| --- | --- | --- |
| HM | 5K or 10K | `round(N × 0.5)`, clamped to [4, N − 5] |
| FM, N ≥ 14 | HM (preferred) or 10K | same, ≥ 6 weeks before race |
| FM, N < 14 | 10K | same as HM: `round(N × 0.5)`, clamped to [4, N − 5] (owner 2026-12-12) |

- Test week: 80–85% of previous week's km, Q2 dropped, one light Q 3–4 days before the test, long run moved to the next day or dropped.
- After the test: 1 E day per 3 km raced before the next Q.

**Session model.** A session is an ordered list of steps `{ zone, distance | duration, repeat?, recoveryM? }` (`recoveryM`: E jog between reps, owner 2026-12-11), stored as JSON. Changing VDOT recomputes paces from steps; it never rewrites the structure. Sessions are written from our own templates; no plans are copied from the book.

### 7.4 Goal and minimum checks (R§8–9)

**Goal warning** [CHOSEN]. `gap = VDOT_goal − VDOT_now`, where VDOT_goal comes from the goal time.

| Condition | Label |
| --- | --- |
| gap ≤ 0 | Realistic, maybe conservative |
| 0 < gap ≤ N/6 | Achievable |
| N/6 < gap ≤ N/4 | Ambitious |
| gap > N/4 | Unrealistic; suggest the time at VDOT_now + the Achievable threshold (N/6, or N/6 × 1.5 below VDOT 40) |

- If VDOT < 40, multiply both thresholds by 1.5.
- FM: if peak km < 60, add "VDOT from shorter races often over-predicts the marathon".
- All paces come from VDOT_now, never from the goal time.

**Minimums** [CHOSEN]:

| Goal | Block | Warn (plan still created) |
| --- | --- | --- |
| HM | km/week < 10 | km/week < 20, or peak < 30, or max long run < 14 km |
| FM | km/week < 20, or N < 12 with km/week < 40 | km/week < 40, or peak < 50, or max long run < 26 km, or 3 runs/week |

FM below the warn line is labeled a "finish" goal, not a "time" goal.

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

The user always confirms. On confirm, only sessions not yet done get new paces. There is no heat-correction formula (backlog).

### 7.6 Logging

- Free runs on days without a session are allowed. They count toward weekly km but not toward adherence.
- A run that differs from the planned session is logged against that session, with a note.
- Logs can be added up to 7 days back, and edited or deleted at any time.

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

Computed over the last 3 weeks (week 0 excluded). [CHOSEN unless noted]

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
- Account deletion is immediate and permanent, including all data, after a confirmation screen.

## 8. Run data sources

- **M1:** manual logging only.
- **M2: Apple HealthKit.** It reads running workouts: distance, duration, start time, average HR. Garmin, COROS and Apple Watch all sync to Apple Health. No km splits (backlog).
  - Matching: when exactly one session is planned that day, suggest the match; the user confirms with one tap. Otherwise the run becomes a free run.
  - Manual logging stays as the fallback.
- **Strava: not used.** The Strava API Policy (effective 2026-06-01) forbids putting Strava data in an LLM context window (§5.3) and caps storage at 7 days (§6.2, §6.4). Per-user analysis is a gray area (§5.4). Revisit only if Strava confirms in writing that a stored training log and per-user evaluation are allowed (section 13).

## 9. AI coach (M2, step 9)

- **Opt-in only**, behind a consent screen. AI receives **summaries computed by core**, never raw HealthKit samples. Check App Review Guideline 5.1.3 before building.
- Model: Claude, called from a Supabase Edge Function; the API key stays on the server. Limit: 10 requests per user per day.
- **9a Explanation:** the LLM turns core results (evaluation, feasibility) into text. It never computes paces or invents training rules.
- **9b Agent:** tools are `packages/core` functions (read plan, read logs, VDOT, evaluation, feasibility, propose a session move). The agent only **proposes**; every proposal passes core validation (7.3: 1 session/day, 10% rule, quality limits), then the user accepts or rejects.
  - It may read the plan, logs, VDOT and evaluations, never account data or email.
  - It answers about running training only. Medical or injury questions get a fixed reply: see a doctor or physio.
  - No chat history stored on the server; the session lives on the device only.
- **9c Evals:** scenario tests that measure correct answers and correct tool calls. The tool list and scenarios are designed when M2 starts.

## 10. Technical

- **App:** Expo (React Native, TypeScript, Expo Router). HealthKit through a config plugin (dev build).
- **Backend:** Supabase (Postgres, Auth, RLS). Each user reads and writes only their own data. Edge Functions for the AI coach.
- **Core:** `packages/core`, pure TypeScript, no UI or Supabase. VDOT, paces, plan generation, evaluation, feasibility, proposal validation, `rules.ts`. Tests first.
- **Tests:** core unit tests, component tests, Maestro E2E.
- **Release:** EAS Build, EAS Update (OTA), TestFlight.
- **Monitoring:** Sentry for errors, PostHog for events. PostHog events never carry health data.
- **UI design:**
  - The look comes from the owner's reference screens, recorded with the decisions and tokens in `docs/design-system/pace-plan/UI-RULES.md`. Skill `ui-ux-pro-max` (CLI 2.15.0, `.claude/skills/ui-ux-pro-max`) is used to look up UX rules and to run its pre-delivery checklist. Other UI skills run only when asked.
  - `docs/design-system/pace-plan/MASTER.md` (generated by the skill) is kept as a record; UI-RULES.md wins where they differ.
  - Every screen passes the skill's pre-delivery checklist before it is done.
  - Styling: Unistyles 3 (`react-native-unistyles`): one typed dark theme, variants for core components. No UI kit. Needs a development build (no Expo Go).
  - Code structure: screen = UI + `use<Name>Screen` hook + `.styles.ts`; shared core components in `apps/mobile/src/components/`. Rules in CLAUDE.md, "UI code structure".
  - Strings: i18next + react-i18next with one locale, `vi` (`apps/mobile/src/i18n/vi.ts`), keys and `{{params}}` type-checked (`as const`). Other languages stay in the backlog.
  - Dark mode only. Font: Bai Jamjuree for text (embedded at build time), numbers use `tabular-nums`; big numbers and their units use DIN Condensed (ships with iOS).
  - Action buttons are pinned at the bottom of the screen, outside the scrolling content (as in the reference screens).
  - Navigation: no tab bar in the first flow, before the runner signs in or creates a plan (the Pace calculator is a single screen). The bottom tabs appear only after sign-in or plan creation (owner 2026-12-11).
  - Tone: compact, data-first. One brand color (lime) for the primary action and the current selection; otherwise color is for zones.
  - Zone colors: the letter E/M/T/I/R always shows next to its color. Contrast 4.5:1 or better; zones are told apart without color vision.

## 11. Milestones

| When | Work |
| --- | --- |
| 08–11/12 | Repo, CLAUDE.md, spec v0.2, research |
| 12–14/12 | Expo, lint, type-check, CI, Supabase project; check the ⚠ numbers in the book |
| 15–19/12 | Fixtures; core VDOT and paces; Pace screen and calculator |
| 22–26/12 | Core plan generator; schema and RLS (needs approval); login; Apple Developer account |
| 29/12–02/01 | Create-plan flow, Plan and Today screens, logging, VDOT update, account deletion, disclaimer |
| 05–09/01 | EAS build, TestFlight, Maestro E2E, Sentry, PostHog, runner interviews during onboarding |
| ~10/01 | **M1 done.** Invite 5–10 beta users |
| 12–23/01 | HealthKit sync and matching; core evaluation and feasibility |
| 26/01–06/02 | AI coach 9a → 9b → 9c |
| ~10/02 | **M2 done** |

If M1 runs late: reduce the Plan screen to a simple list; never reduce pace accuracy.

## 12. Metrics

First 2 weeks of beta (from ~2027-01-10):

| Metric | How | Target |
| --- | --- | --- |
| Activation | Invited users who created a plan | ≥ 8/10 |
| Adherence | Planned sessions that got a log | ≥ 60% |
| Return | Users who opened the app on ≥ 3 different days | ≥ 5 |
| Pace trust | "Yes" to "do the app's paces feel right to you?" | ≥ 80% |
| Critical bugs | Crashes, or a pace that disagrees with the reference | 0 pace bugs |

M2:

| Metric | How | Target |
| --- | --- | --- |
| Auto-match | Logged sessions that came from Health | ≥ 70% |
| Adherence before/after Health | Compare adherence | Up |
| Agent evals | Share of eval scenarios passed | Tracked per change |
| LLM cost | Cost per user per week | Tracked |

PostHog events: `app_opened`, `plan_created`, `run_logged`, `vdot_updated`, `health_synced`, `session_matched`, `ai_opt_in`, `agent_suggestion_accepted`.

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

## 14. Risks

| Risk | Mitigation |
| --- | --- |
| V.O2 already does this, with watch sync | Vietnamese, free, Vietnamese races; AI coach grounded on core rules |
| Paces differ from familiar tables | 2 s/km tests against vdoto2.com; shown as estimates |
| Manual logging makes users quit | Apple Health in M2; track adherence before/after |
| User does not use Apple Health | Keep manual logging; if common, revisit Strava |
| Plan causes injury | Staircase + 10% rule, long-run caps, quality limits, minimums, disclaimer, 5K check |
| LLM invents training rules or wrong paces | Agent only calls core tools; proposals validated by core and accepted by the user; evals |
| LLM cost | 10 requests/user/day; track cost per user |
| M2 too big | Cut 9c, then 9b |
| Scope creep | Anything outside the current milestone's steps goes to the backlog |

## 15. Open items

- [ ] Check in *Daniels' Running Formula* 4th ed. before the plan generator ships: M limit (110 min / 29 km vs 90 min / 26 km), split T limit (30 min), ≥ 80% easy volume.
- [ ] Ch.9 detraining table (for M2). If not available, drop that rule and suggest a re-test instead.
- [ ] Read App Review Guideline 5.1.3 (health data) before step 9.
- [ ] Design agent tools and eval scenarios at the start of M2.
- [ ] Schema for: disclaimer acceptance time, "bad conditions" flag, age/HRmax, HealthKit workout IDs. Needs approval before migration.
