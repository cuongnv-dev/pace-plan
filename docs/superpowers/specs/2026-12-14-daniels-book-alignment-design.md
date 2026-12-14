# Daniels book alignment: paces, plan generator, runner profile (design)

Date: 2026-12-14. Owner decisions taken in conversation on 2026-12-14 unless marked "my call".

## 1. Intent

PacePlan digitizes Jack Daniels' method (*Daniels' Running Formula*, 4th ed., Vietnamese edition). The book arrived; this design brings paces, plan generation and the create-plan inputs in line with it. Guiding rule (owner): **when the book has a rule, follow the book; our own rules stay only where the book is silent, labelled [CHOSEN].** The owner wants the plan generator complete in this round, all plan options included.

The app will be **published to outside users**, and the repo is **public**. So:

- No book table or plan is copied into the app or the repo. Paces stay formula-based, fitted to the book. Plans are generated from rules taken from the book; session contents are sized by the book's limits, not transcribed. (spec 7.3 "no plans are copied from the book" stays.)
- Book photos and transcriptions live in `docs/research/book-notes/` (git-ignored, local only): `photos/` (page map in `ch13-summary.md` and `ch14-summary.md`), `ocr/`, and the two chapter summaries. Only small samples of book numbers may appear in tests as fixtures.
- Risk to note: encoding a plan's *structure* (per-week fraction of peak, which Q type falls in which week) is closer to the book than encoding general rules. This design does encode structure rules (section 5) but writes them as rules or short patterns, never workout text. The owner accepted plan-by-chapter structure with this in mind.

## 2. Goals, non-goals, anti-goals

Goals:

- Zone paces within 2 s/km of book Table 5.2 for VDOT 30–85.
- Plans that follow chapter 13 (HM) and the six options of chapter 14 (FM), chosen by a suggestion the user can change.
- A runner-profile step before plan creation, modelled on the book's "Hồ sơ người chạy" form.

Non-goals (backlog, spec section 13):

- User-added races inside a plan (book question 8, "races in the next 4 months"). The book's race-insertion rule is written in core but has no UI.
- Training surface (book question 6).
- Altitude pace adjustment (p371–372).
- A profile screen (data is collected now, shown later).

Anti-goals (failure even if it works):

- A pace or plan rule that the book contradicts.
- Copied book tables or workout text in the public repo or the shipped app.
- Paces faster than the runner's current VDOT (spec 7.4 safety rule stays).

## 3. Constraints

- Project rules (CLAUDE.md): `packages/core` pure TS, tests first; every threshold in `rules.ts` with a source label; screens follow the UI code structure; no schema/RLS change without the owner (the `profiles` table below is approved).
- spec 3: users who cannot run 5K continuously stay out of scope; the 5K gate stays (my call: the FM Basic plan still serves low-base and returning runners who pass it).
- M1 timeline (~2027-01-10) is at risk from this scope; the owner chose scope over date.
- Plan 3a (create plan + Today) is mid-flight: Tasks 1–2 merged (PR #26, #27). Tasks 3–6 must be re-planned on top of this design.

## 4. Approaches considered

Paces:

- A. Tune the formula: E fractions, R gap, M correction. **Chosen** (after the publish decision).
- B. Embed Table 5.2/5.3 and interpolate. Rejected: copies a book table into a public repo and app. (Owner first picked B, then the publish answer ruled it out.)

Plan generator:

- A. Keep one framework for HM and FM (Ch.10 phases + staircase) and only fix numbers. Rejected: FM plans would still look unlike the book.
- B. One framework per distance: HM from chapter 13, FM from the plan options of chapter 14. **Chosen.**

FM plan options:

- One plan (4-week cycle) now, others later; or all six now. **All six now** (owner).

Plan choice:

- App suggests, user can change (**chosen**); or user picks from all six with no default.

FM peak P:

- User input, or derived. **Derived from the existing staircase rule** (owner): no new input.

## 5. Decisions

### 5.1 Paces (core `paces.ts`, `rules.ts`)

Reference changes from vdoto2.com to book Table 5.2 (p136–138); spec 7.1 updated. Fixtures: 10–15 rows sampled across VDOT 30–85 from the photos, each test noting "book Table 5.2 p13x"; max error 2 s/km per zone.

| Zone | Rule | Fit today |
| --- | --- | --- |
| E | Fraction of VDOT: fast end 0.73, slow end 0.63 (was 0.70/0.62, fitted to vdoto2) | ≤ 2.1 s/km over VDOT 37–85; builder may refine the two constants to ≤ 2.0 |
| M | Predicted marathon pace (unchanged) for VDOT ≥ 40; below 40 a correction fitted to the book (book M is 3–11 s/km slower at VDOT 30–39) | ≤ 2.5 s/km at 40+ today |
| T | 0.88 (unchanged) | ≤ 2 s/km |
| I | 0.975 (unchanged) | ≤ 3 s/km on 400 m rows (1 s rounding = 2.5 s/km) |
| R | I minus a gap per 400 m that follows the book's 6/7/8-second rule (p136: 6 s near VDOT 60, 7 near 50, 8 near 40). Table rows show 8 s up to ~47, 7 at 48–49, 6 from 50 | Today I − 15 s/km is 5–8 s/km slow below VDOT 49 |

- The M correction and the R gap are fitted functions of VDOT (smooth, no lookup table); labels `[DANIELS Table 5.2 fit]`. Builder's call how (piecewise linear in VDOT is enough); acceptance is the 2 s/km fixture test.
- Book cross-check rules from ch.14 (p321, p355, p372): T = M − 15 s/1600 m; I = T − 6 s/400 m; R = I − 3 s/200 m. These are for runners without a VDOT; the app always has one, so they are not used, only noted in the research doc.
- `VDOT_LIMITS.min`: 39 → **30** (Table 5.2 starts at 30; Table 5.3 has no E column for 20–29). spec 7.2 updated, D1 note removed.
- Training-block VDOT may go below 30 (5.4); the pace formula is valid there.

### 5.2 Shared rules (core `rules.ts`)

| Rule | Value | Source |
| --- | --- | --- |
| Volume step | every **4** weeks (was 3): + min(1.6 km × runs/week, 16 km, 10% of level) | DANIELS p85, p302, Ch.2 |
| Peak caps | 3/4/5/6 runs → 45/65/85/110 km stay, plus HM ≤ 129 km | caps CHOSEN; 129 km DANIELS p302 |
| 10% rule (≤ 110% of the max of the previous 3 weeks) | **removed** from generation and from agent-proposal validation (spec 9b) | owner: Daniels does not use it; the book's P patterns break it (e.g. 0.9P → 1.0P) |
| HM with 3–4 runs/week | allowed with a warning "sách khuyên từ 5 buổi"; 3 runs: L + 1 Q; 4 runs: L + 2 Q with ≥ 1 E day between Q | CHOSEN (owner) |
| Long run FM | ≤ 30% of week (< 64 km) / 25% (≥ 64 km), ≤ 150 min (unchanged) | DANIELS p85, p354 |
| Long run HM | ≤ min(25% of week, 120 min) | DANIELS Ch.13 p303+ |
| Min E run | 30 min at the E slow-end pace, rounded **up** to 0.5 km (was 3 km); fewer runs if the week cannot fill them (unchanged behaviour); applies in race week too | DANIELS p83 Fig 4.1 |
| M per session | week ≥ 64 km: < min(20% of week, 29 km); week < 64 km: < 30% of week; always ≤ 110 min. HM tables: M days ≤ 10% of week and ≥ 6 km | DANIELS p88, p354; Ch.13 p303 |
| T per session | ≤ 10% of week and ≤ 24 km; continuous ≤ 20 min; cruise reps 5–20 min with 1 min rest per 5–6 min; HM broken T ≥ 6 km (flagged to re-check on p303) | DANIELS Fig 4.1, p303, p354 |
| I per session | ≤ min(8% of week, 10 km); rep ≤ 5 min; jog ≤ rep time. H (hard by time, I effort): total ≤ time to run min(10 km, 8% of week) at 5K race pace | DANIELS Fig 4.1, p306, p354 |
| R per session | ≤ min(5% of week, 8 km); rep ≤ 2 min; recovery 2–3 × rep time | DANIELS Fig 4.1, p302, p354 |
| Combos | T with L or R: ½ of each normal amount; T + I + R: ⅓ each; I with R: ½ each | DANIELS p308, p354 |
| ≥ 80% easy | **removed** (not in the book) | owner |
| Floors (T 3 km, I 2.4 km, R 1.6 km) | stay | CHOSEN |
| Rep length by VDOT | I 1000 m, or 400 m when 1000 m > 5 min; R 400 m, or 200 m when 400 m > 2 min | DANIELS rep caps; Table 5.2 blanks |
| Strides | 6–8 × 10–20 s at R effort, ~1 min easy between, on 2 E days a week through the plan; none in the last 3 weeks (FM 5-week) / after HM week 22; Phase I and HM: 10 on 3 E days | DANIELS p300–302, p320, p355 |
| Q spacing | 2–3 E days between Q days; Q1 on the weekday of the race (Sunday default), Q2 Wed/Thu | DANIELS p319–320, p335 (FM) |
| Warm-up / cool-down | in every Q session; length 10–20 min E or ~3 km as the book's sessions show (builder picks one rule per plan type, my call: 10 min E each, 15 min for marathon Q1) | DANIELS p303, tables |
| After a race | 1 E day per 3 km raced before the next Q | DANIELS p309, p320, p354 |
| Race inside a week | replaces that week's Q1; 3 E days before; one moderate T session 4 days before a weekend race | DANIELS p320, p354 (core only, no UI) |
| Mid-plan auto test | **removed**. Plans keep the book's suggested race slots as normal sessions marked "may be replaced by a race" | owner |

### 5.3 Plan length and fitting

- Race date **12–26 weeks** out (was 8–20). Below 12: blocked with the reason.
- Each plan has a native length. Fewer weeks: take the last N weeks (book: start later / jump into the middle, p334–335, p357). More weeks: prepend base weeks (E + strides, staircase volume), then the plan (p334–335).
- HM: shorten Phase I first, then II/III/IV, each ≥ 4 weeks (p303, p306, p309). Phase I may be skipped only with ≥ 5 runs/week, ≥ 48 km/week, consistent ≥ 4 weeks (p300); if the fit needs it anyway, the plan is created with a warning.
- A plan whose fit would break its minimum is not offered (5.6).

### 5.4 Training-block VDOT

- 2Q plan: first 6 weeks at VDOT_now − 2, next 6 at − 1, last 6 at VDOT_now (p321).
- 4-week cycle: first 8 weeks − 3, then + 1 per 8 weeks (p336).
- Base = **VDOT_now, never the goal** (spec 7.4 rule kept). Other plans: VDOT_now throughout.
- Stored per week in `plans.weeks`. A VDOT update (spec 7.5) replaces VDOT_now; offsets keep applying to remaining weeks.

### 5.5 Plans

Common: weekly km and sessions come from the rules above; sessions are generated, not copied. Each plan below names what the generator must reproduce. Per-week patterns (fractions of P, Q type per week) are derived from the tables in `book-notes/` by the builder and **shown to the owner for approval before coding** (one table per plan in the implementation plan).

**HM (chapter 13), native 24 weeks**

- Phases I–IV of ~6 weeks (I: E + strides, building to 5 days and 48 km; II: R + T; III: H/I + T; IV: T, M, combos, taper).
- Volume: staircase (5.2), every 4 weeks in I and II.
- Q: Phase II–III three Q days a week: Sunday L or M (alternating), plus R and T+R (II) or H/I and T (III); IV one to three Q days as the book's weeks 19–24 show.
- Final three weeks follow the book's shape: L shortened to ≤ 110 min / 20% (wk 22), strides stop, last T 4 days out, 30–45 min E days.
- Session sizes from limits; rep counts from the % caps (book tables print none).

**FM Basic (Table 14.2), native 18 weeks**

- 3–5 runs a week (sessions A–E; 3 runs = A, C, E).
- Weeks 18–10: run/walk by time (needs a walk step, 5.7), then T by time; week 10 a continuous 10K (race slot).
- Weeks 9–2: two Q (L, M or T by time), ≥ 2 E days between; race week by minutes.
- Time-based: sessions are durations, not km; week km is shown as an estimate at the E pace.

**FM 2Q (Table 14.3), native 18 weeks**

- Two Q every week; ≥ 6 weeks of running before; P-fraction per week 0.7–1.0, week km = min(fraction × P, staircase level).
- Q1 rotates long E, M blocks, T inside a long run; Q2 rotates T and I+R. Bold (droppable) sessions are marked optional.
- Race week by minutes (90/60 min E, short T on day 5, then 50, 30–40, 0–20, 20–30 min).
- Book bands by P (≤ 64, 66–89, 90–113, 114–137, 138–161, 163–194, > 194 km) select session sizes; the generator sizes from limits and uses the band only where the book changes the session type.

**FM 4-week cycle (Table 14.4), native 26 weeks**

- Three weeks of 2Q, then one E-only week at P (no-Q weeks 26, 22, 18, 14, 10, 6, 2). Fits the existing recovery-week rule.
- Same Q rotation idea as 2Q; L cap column "less than X km & Y min".

**FM 5-week cycle (Table 14.5), repeatable**

- Sunday L/M alternate; Wed T; Thu R, I, or I & R; E + 6–8 strides on two days. Cycles repeat to fill N.
- Last 3 weeks: no strides, flat; last 2 weeks repeat week 1; final L 90 min; last T 4–5 days before the race. The book says to use Table 14.3 sessions for the last 3 weeks.

**FM Final 18 weeks (Tables 14.6 miles / 14.7 km / 14.8 time)**

- For P ≥ 125 km (book: ≥ 100 mi) and a continuous 2 h long run.
- One Q on day 4–5 plus an L or M session; P-fraction 0.6–1.0; week 18 is race week.
- km version is the default; the time version (14.8: TIR, TL, MT, ME, T notation; L 120–150 min) is a variant chosen with the plan (my call: offered as "theo thời gian" toggle on the same plan).

**FM Final 12 weeks (Table 14.9)**

- Two Q a week, ≥ 2 E days between; Q types rotate L (32–35 km), MT, TLT, T big-volume, IR / TIR; P-fraction 0.7–1.0; race week by minutes.

### 5.6 Plan suggestion (FM)

Offered when (all [CHOSEN] except where noted):

| Plan | Offered when |
| --- | --- |
| Basic | always |
| 2Q | ≥ 5 runs/week, consistent ≥ 6 weeks (book p319) |
| 4-week cycle | ≥ 5 runs/week, consistent ≥ 4 weeks |
| 5-week cycle | ≥ 5 runs/week |
| Final 18 | ≥ 125 km/week, longest run ≥ 120 min, free time ≥ 2 h a day (book p357–358) |
| Final 12 | 12–17 weeks to race, consistent ≥ 4 weeks |

Default, first match wins:

1. No fast workouts in the last 6 weeks, or < 40 km/week → Basic.
2. ≥ 125 km/week with the Final 18 conditions → Final 18.
3. 19–26 weeks → 4-week cycle.
4. 12–18 weeks and consistent ≥ 6 weeks → 2Q.
5. 12–18 weeks otherwise → Basic.

A plan is also hidden when its fit (5.3) is impossible or a session would exceed the free time per day. The suggestion screen shows the default with its reasons ("55 km/tuần, đã tập bài nhanh, còn 22 tuần") and the other offered plans with 1–2 sentences each, paraphrased from Table 14.1. HM has one plan; no choice step.

### 5.7 Runner profile and data

Create-plan flow gains a "Hồ sơ người chạy" step before plan choice (book form questions in brackets):

| Field | Status | Use |
| --- | --- | --- |
| km/week, average of the last 6 weeks [1] | existing, relabelled | volume |
| Longest run in the last 6 weeks, km and **minutes** [2] | minutes new (was "last 30 days", km) | long-run cap; Final 18 condition |
| Recent race result [3] | existing (VDOT) | paces |
| Free time per day, hours [4] | new | suggestion; long sessions |
| Runs per week [5] | existing (3–6) | volume, suggestion |
| Fast workouts in the last 6 weeks (yes/no) [7] | new | suggestion |
| Consistent running: < 4 / 4–5 / ≥ 6 weeks | new | HM Phase I skip, 2Q |
| Goal race: distance, date, goal time [9] | existing | plan |
| Name, birth year, sex, weight kg, height cm | new, **optional** | profile screen later |

- New table `profiles` (one row per user: `user_id` PK → auth.users, `display_name`, `birth_year`, `sex`, `weight_kg`, `height_cm`, timestamps), RLS owner-only read/write, RLS tests. **Approved by the owner 2026-12-14.**
- Other profile answers go into `plans.input` (jsonb); plan type, P and per-week VDOT into `plans.input` / `plans.weeks`. Walk steps (`zone: 'W'`) live in `planned_sessions.steps` (jsonb). No other schema change. `kind = 'test'` stays allowed but is no longer produced.
- Weight, height and sex are health data: App Store privacy label must list them (spec 7.10).
- "Longest run in the last 30 days" (Frandsen 110%/30 days rule, [OTHER]) becomes "last 6 weeks" to match the book form; the 110% rule keeps working on the longer window (my call; flag in review).

### 5.8 Builder-check answers (my calls unless marked)

- **P patterns**: the fraction is of P; week km = min(fraction × P, staircase level) for every FM plan that uses P (2Q, 4-week, 5-week, Final 18 km, Final 12). P itself is the staircase peak, so the book's pattern shows once the staircase reaches P (owner).
- **Floor vs cap** (e.g. HM M "≤ 10% and ≥ 6 km" at 40 km/week): when the cap is below the book's minimum, the session becomes E + strides, the same behaviour as today's floors (owner).
- **Q spacing**: "2–3 E days between Q" is the FM rule (p319–320, p335). HM uses chapter 13's day pattern (Sun / Tue / Fri in II, Sun / Wed / Thu in III).
- **Time-based plans** (Basic, Final 18 time): sessions are durations; staircase, peak caps and the 30-min minimum do not apply; week km and `peak_km` / `max_long_run_km` are stored as estimates at the E slow-end pace. Basic with N > 18 repeats its first block (weeks 18–16 shape) instead of continuous base running.
- **Suggestion**: default rules are checked only against offered plans, first match wins, Basic is the final fallback. Basic is exempt from the free-time check. The free-time check covers weekday sessions; the long run is assumed to fit a weekend day.
- **VDOT offsets on fitted plans**: offsets follow the plan's own week numbers (weeks to race). A window cut to the last N weeks starts at the offset of that window; prepended base weeks use the first block's offset. The 4-week cycle follows the book literally (−3, −2, −1 over 8/8/10 weeks) and never reaches VDOT_now.
- **Server**: `create_plan` holds no week-range check (checked 2026-12-14); the 12–26 range is enforced in core and the app.

## 6. Spec and doc changes

- spec 5 (M1 step 4), 7.1, 7.2, 7.3 (rewritten per distance and plan), 9b and 14 (drop the 10% rule), 7.4 (minimums reviewed against plan options), 7.10 (privacy label), 13 (backlog items above), 15 (close the ⚠ items: M limit confirmed 110 min / 29 km, split T replaced by p354 rules, 80% removed).
- `docs/research/daniels-rules.md`: replace provisional notes with book page references; no tables copied.
- `rules.ts` labels: `[DANIELS p.X]` per value.
- Memory notes D1/D2 provisional: closed when the code lands.

## 7. Left to the builder

- The fitted M correction and R gap functions (acceptance: fixture test ≤ 2 s/km).
- Per-plan week patterns (P fractions, Q type per week) derived from `book-notes/`, each shown to the owner before coding.
- Exact warm-up/cool-down rule per plan type within 5.2.
- Task split within each plan. Order (approved 2026-12-14): Plan 2c paces → 2d shared rules + HM → 2e FM plans + suggestion → rewritten Plan 3a Tasks 3–6 (profile table, create-plan flow). The spec was updated first, on 2026-12-14.
