# Plan 2e: FM plans from Daniels Ch.14 + plan suggestion (overview for approval)

**Replaced later (spec 7.3 is right):** D2, D10 and D13, the cuts of printed sessions, by Plan 2f (owner 2026-12-20). D3 and D4: P is the longest week really run, and week km = min(fraction × staircase peak, staircase level, P) (owner 2026-12-21, question 7). D5: Q1 and Q2 keep their days, but the book weeks lie on one line of dates counted back from the last long run (owner 2026-12-21, question 2).

> **Approved by the owner 2026-12-14** (D1–D19 as proposed, week patterns of section 4). This is the approval document: the split, the decisions, and the week pattern of every program. After the owner approves it, each sub-plan gets a detailed TDD plan (writing-plans format), written and approved one at a time. No code before that.

**Goal:** FM plans follow the book's six Chapter 14 programs cell by cell, fitted to the runner's input with the shared rules of Plan 2d; the app suggests one program and shows the other offered ones with the reason they are not suggested. Unsuitable programs are hidden (owner 2026-12-14).

**Spec:** `docs/spec.md` 7.3 (Plans, Fitting, Weekly volume, Training-block VDOT, Plan suggestion FM, Session model). Design: `docs/superpowers/specs/2026-12-14-daniels-book-alignment-design.md` 5.3–5.8. Book data: `docs/research/book-notes/ch14-summary.md` (git-ignored), re-checked against all photos of p313–374 on 2026-12-14 (section 5 of the notes; 16 small fixes, no cell number wrong, every page found).

**Architecture:** same shape as HM (Plan 2d-b). New folder `packages/core/src/plan/fm/`:
- `tables.ts`: book cells as structured data, one entry per cell, units converted to km, page label per table.
- `sessions.ts`: cell → steps, cut by the zone caps (like `hmSession`).
- `generate.ts` (2Q family: 2Q, 4-week, Final 12), `final18.ts`, `cycle5.ts`, `basic.ts`: one generator per program family, all using the shared fill, strides, staircase and validate code.
- `suggest.ts`: offered / hidden / default + reasons.

`generatePlan` routes FM by a new `input.fmPlan`. The v0.2 FM generator and its CHOSEN rules (`PHASE_Q`, `Q_PER_WEEK`, `TAPER`, FM `DAY_PATTERN`, FM phase lengths) are deleted in 2e-a.

## 1. Size

| Program | Book table | Cells |
| --- | --- | --- |
| 2Q | 14.3: 7 bands × 17 weeks × 2 Q + race week | ~245 |
| 4-week cycle | 14.4: 7 bands × 19 Q weeks × 2 Q + race week | ~270 |
| Final 12 | 14.9: 11 weeks × 2 Q + race week | ~25 |
| Final 18 km / time | 14.7 (km), 14.8 (time) | ~35 + ~30 |
| 5-week cycle | 14.5: day pattern only; sizes from limits; last 3 weeks from 14.3 | ~10 |
| Basic | 14.2: A–E by time, run/walk | ~60 |

One plan or PR cannot hold this. Split below; each sub-plan is one PR.

## 2. Sub-plans, in order

| # | Scope | Needs |
| --- | --- | --- |
| **2e-a** | FM engine + **2Q** (all 7 bands): cell format, mile → km, band by P, P-fraction volume, Q1/Q2 days, race week by minutes, training-block VDOT (−2 / −1 / 0), fitting (last N weeks; base weeks before), optional (bold) sessions, `fmPlan` input. Replaces the v0.2 FM generator; until 2e-e every FM plan is 2Q. Spec 7.3 wording updated. | — |
| **2e-b** | **4-week cycle** (26 wk, NoQ weeks, VDOT −3 / −2 / −1, "L < X km & Y min") and **Final 12** (L, MT, TLT, big-volume T, IR, TIR, progression run to T) | 2e-a |
| **2e-c** | **Final 18** km (one Q on day 4–5 + an L or M day) and its time variant (TIR, TL, MT, ME, EM, "T 40" notation), **5-week cycle** (sizes from limits, repeat to fill N, last 3 weeks from 2Q) | 2e-a |
| **2e-d** | **Basic** (A–E sessions, 3–5 runs, `W` walk zone, run/walk by time, weeks 9–2 two Q, N > 18 repeats the first block) | 2e-a |
| **2e-e** | **Suggestion**: profile fields in `PlanInput` (longest run minutes, free hours a day, fast workouts yes/no, consistent weeks), offered / hidden / default, a reason line for each offered program (our own words) | 2e-a … 2e-d |

Plan 3a Tasks 3–6 (profile step, plan-choice screen, `profiles` table) come after 2e-e, as agreed.

## 3. Decisions for the owner

My proposal per row; your call in the last column. D13–D19 come from the photo re-check.

| # | Question | Proposal | Quyết |
| --- | --- | --- | --- |
| D1 | Cells are in miles (14.3, 14.4, 14.9). | 1 mi = 1.609 km, round the step to 0.1 km. Printed rep lengths stay in metres (800 m, 1 km, 1,200 m; "1 I" = 1 mile = 1,609 m). |  Duyệt |
| D2 | Printed amounts vs our zone caps (T 10%, I 8%, R 5%, M 20% / 29 km, I/R halves in combos). | Same as HM: printed amounts are maxima, caps cut them (drop last reps / shorten), below the floor the cell becomes E + strides. |  Duyệt |
| D3 | Which band (2Q, 4-week). | Band of **P** (planned peak), fixed for the plan. Book gaps (64/66, 161/163) go to the lower band. |  Duyệt |
| D4 | Week km. | min(fraction × P, staircase level that week) (spec). The E parts of a cell count in the week; E runs fill the rest. |  Duyệt |
| D5 | Q days (2Q, 4-week, Final 12). | Q1 on the long-run day (default Sunday), Q2 = Q1 + 3 days (Wednesday). 2 E days before Q2, 3 after. |  Duyệt |
| D6 | Bold (droppable) cells. | Kept, flagged `optional: true` on the session so the app shows "có thể bỏ nếu mệt". New optional field on `Session` (JSON, no schema change). |  Duyệt |
| D7 | Fewer weeks than native. | Take the last N weeks (p334–335, p357). Training-block VDOT follows weeks to race. |  Duyệt |
| D8 | More weeks than native. | Prepend base weeks: E + strides on 2 days, staircase volume, no Q (spec). Basic repeats weeks 18–16 instead. |  Duyệt |
| D9 | Runs/week below a program's need. | Suggestion hides 2Q, 4-week, 5-week, Final 12 below 5 runs. Core still accepts them; no extra rule. |  Duyệt |
| D10 | Race week. | Book minutes day by day (day 7 → day 1); the day-5 T session is cut by the T cap like any cell. |  Duyệt |
| D11 | Book data in a published app (spec 7.3: "no table copied"). | Cells stored as numbers (zone, distance, reps, rest), not book text; page labels kept. Your call "dùng đúng mẫu sách" replaces the old spec line; I reword spec 7.3 in 2e-a. |  Duyệt |
| D12 | Final 18 mile table (14.6). | Not built: km (14.7) and time (14.8) cover it. |  Duyệt |
| **D13** | p354 says "at most 4.8 km per T session", but the tables print up to 12.9 km of T in one session (e.g. 4T + 4 min + 4T). | Read 4.8 km as the longest **continuous** T block, which matches our "continuous T ≤ 20 min" (≈ 4.8 km at T for most runners). Keep the tables' totals under the 10% / 24 km cap. Continuous T blocks in cells ("4T", "5T") stay as printed only when ≤ 20 min; longer ones are split into cruise reps with 1 min rest per 5 min. **Replaced by the owner 2026-12-20: printed blocks are never split.** |  Duyệt |
| **D14** | Table 14.4 band 1 wk 15 and 11: Q1's tail is printed inside the Q2 cell. | Read as Q1 = 2E + 2×1T (1 min) + 2T + 2 min + 1T + 1E, Q2 = 2E + 4×1T (1 min) + 8×200 R + 2E (same as band 1 wk 7 and 3). |  Duyệt |
| **D15** | Printed typos: "20 jg" (wk 7, bands 1/2/5), "200 E" (band 5 wk 23), "34 m" (band 7 wk 17), "2T + 2" (band 4 wk 15), "400 phút E" (14.7 wk 18). | 200 m jog, 200 m jog, 34 km, 2T + 2E, 50 min E (the mile table's value). |  Duyệt |
| **D16** | Table 14.9 wk 9 Q2: printed total 23 mi, pieces add to 17. | Build the pieces as printed (5T, 4T, 3T, 1T); ignore the total. |  Duyệt |
| **D17** | Table 14.9 wk 2 and race week print no P fraction. | wk 2 = 0.7 (as 2Q wk 2), race week by minutes. |  Duyệt |
| **D18** | 14.8 "EM 60-40" is never defined. | 60 min E then 40 min M (the order of the letters, like ME 80-60 = 80 min M + 60 min E). |  Duyệt |
| **D19** | Basic is time-based: wk 7 "1 h 45 M" and wk 3 "2 h 15 M" exceed the M cap (≤ 110 min, 29 km); wk 4 L is 150 min. | Time-based plans keep the book's minutes; zone caps apply only to km plans (spec already exempts time plans from staircase and peak caps). Week 3's M run shows a warning "dài hơn giới hạn M chung của sách". |  Duyệt |

## 4. Week patterns (spec: approved by the owner before coding)

Shapes only; sizes come from the band cells. Types: **L** long E run · **M** M run (E + M) · **MT** M blocks with T between · **TLT** T + long E + T · **T** T or cruise reps · **I**, **IR**, **TIR** · **NoQ** E only + strides on 2 days. Bold = optional.

**2Q (14.3), 18 weeks; P fraction per band as printed (0.7–1.0)**

| Wk to race | 18 | 17 | 16 | 15 | 14 | 13 | 12 | 11 | 10 | 9 | 8 | 7 | 6 | 5 | 4 | 3 | 2 | 1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Q1 | MT | **TLT** | L | M | TLT | L | M | E+T | L | **MT** | M (bands 3+: TLT or M) | L | MT | **TLT** | L | M | T+E | race wk |
| Q2 | T | IR | T | **T** | I | T | **T** | IR | M | T | I | **M+T** | T | IR | I (bands 4+: TIR) | **T** | MT | day-5 T |

VDOT: wk 18–13 VDOT_now − 2, wk 12–7 − 1, wk 6–1 VDOT_now. Band 6 wk 9 Q1 is bold (fixed in the notes).

**4-week cycle (14.4), 26 weeks; NoQ weeks 26, 22, 18, 14, 10, 6, 2**

| Block week | 1st after NoQ (25, 21, 17, 13, 9, 5) | 2nd (24, 20, 16, 12, 8, 4) | 3rd (23, 19, 15, 11, 7, 3) |
| --- | --- | --- | --- |
| Q1 | L "< X km & Y min" | E + M | T cruise |
| Q2 | T + H (I pace) + R | M blocks | T + R (+ T) |

VDOT: wk 26–19 − 3, 18–11 − 2, 10–1 − 1 (never VDOT_now, design 5.8). Race week by minutes.

**Final 12 (14.9), 12 weeks, two Q**

| Wk | 12 | 11 | 10 | 9 | 8 | 7 | 6 | 5 | 4 | 3 | 2 | 1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P | 0.8–1.0 → 1.0 | 0.9 | 0.8 | 1.0 | 0.9 | 0.7 | 1.0 | 0.8 | 0.7 | 0.7 | 0.7 (D17) | race wk |
| Q1 | MT | TLT | L 32 km | MT | TLT | L 35 km | progression to T (last 6 km) | TLT | L 35 km | MT | TL | 90 min E |
| Q2 | big T | IR | progression to T (last 5 km) | big T | I | MT | big T | IR | TIR | T | T | day-5 T |

"0.8–1.0" in wk 12: I take 0.9 unless you prefer 1.0. VDOT_now throughout.

**Final 18 km (14.7), 18 weeks, one Q on day 4–5 plus an L or M day**

| Wk | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P | .8 | .9 | .8 | .9 | 1.0 | .8 | 1.0 | .9 | .9 | .8 | .9 | .8 | 1.0 | .9 | .8 | .7 | .65 | race |
| Sessions | L + M | T | T (race slot) + L | T + T | L + M | T | M | TLT + L | M | T + T | L | M + T | T | L + MT | T | M + T | T | minutes |

Weeks are numbered from the start (wk 18 = race week). "0.6–0.7" → 0.65. Sessions keep the printed order of the week; the first listed session sits on the long-run day only when it is L or M, otherwise on day 4.

**Final 18 time (14.8)**: same 18 weeks, sessions by minutes (wk 1 L 120–150 + TIR 15-10-5 … wk 17 TL 40-80 + T 40, wk 18 race week). No P fraction in the book: week volume = staircase level (D4 without a fraction). Race slots wk 6 "T race to 25K" and wk 15 "I race 5–10K" are normal sessions marked "may be replaced by a race".

**5-week cycle (14.5)**: Sun L / M alternate, Wed T, Thu R → R → I → R → I+R over weeks 1–5, E + 6–8 strides on Mon and Sat. Cycles repeat back from the race; the last 3 weeks use 2Q's weeks 3–1 for the band (book p315), no strides, final L 90 min, last T 4–5 days out. Sizes from the zone limits; P fraction 1.0 (the book prints none).

**Basic (14.2), 18 weeks, 3–5 runs, by time**

| Weeks | Shape |
| --- | --- |
| 18–16 | run/walk 1:00 / 1:00 building to 3:00 blocks (A, C, E; B, D repeat A) |
| 15–14 | run/walk 5:00 / 2:00 / 4:00 blocks; wk 14 ends with 15–20 min continuous |
| 13–12 | T by time (3:00 and 5:00 reps, walk rest) + strides; E 3 × 10:00 |
| 11–10 | 20:00 T (wk 11) and continuous running; wk 10 race slot "10K" |
| 9–2 | Q1: L 90 → 150 min or M 105 / 135 min or T + 1 h E + T; Q2: T by time (6–12 min reps); ≥ 2 E days between |
| 1 | race week by minutes |

3 runs = A, C, E; 4 runs = A, C, E + B; 5 runs = all. Walk steps use the new zone `W`.

## 5. Risks

- At low P, many cells are cut by the caps (D2), as in HM; more visible in FM because the cells are bigger.
- 2e-a replaces the FM generator: FM assertions in `test/plan/generate.test.ts` and `validate.test.ts` that pin v0.2 behaviour are rewritten; each removed assertion is listed in the 2e-a plan.
- Basic and the time variant are measured in minutes: the Today / Plan screens (Plan 3a) must show durations. Flagged for Plan 3a.
- D13 reads the 4.8 km sentence in a way the book does not state. If you read it literally (≤ 4.8 km of T per session), most 2Q / 4-week Q2 cells shrink to 3 mi of T.
