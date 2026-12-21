# Plan 2d-b: HM sessions follow the book's week-by-week shapes

> Status: built 2026-12-14 (PR #30). Replaced later by Plan 2g (owner 2026-12-21): printed amounts run uncut from a 48 km peak, repeated T with R uses the full 10%, 3–7 runs a week, and book weeks count back from the last long run.

**Goal:** each HM week uses the workout shape the book prints for that week (Tables 13.1–13.3), not one fixed shape per session type. Sizes still come from the book's caps (R 5%, T 10%, I 8% / 10 km, H time rule, M 10% / 20%, L 25% / 120 min).

**Why:** the 2026-12-14 comparison (`.superpowers/sdd/2026-12-14-plan-2d-shared-rules-hm/hm-vs-book.md`) found 5 groups that differ from the book. Owner: follow the book.

## What changes

1. **Week table carries the shape.** `HM_WEEKS` names a per-week session (e.g. `R200`, `R400`, `Rset`, `T1600`, `T3200`, `T20`, `H2`/`H3`/`H4`/`H5`, `I1000`, `TR1600`, `T3200R`, `T56R`, `RTR`), so one code = one book cell. `sessions.ts` builds each from the cell's rep length, rest and fixed parts; the rep count fills the book cap.
2. **Combos as printed.** Fixed amounts run as printed (4×200 R, 6×200 R, one 1600 T, 20 min T, 5–6 km T). Where a cell prints a rep but no count ("repeated 3200 T + 4×200 R"), the T count is ½ of the T cap (p308 rule).
3. **Rests as printed.** I 1000 m: 3 min jog. H: 2/1, 3/2, 4/3, 5/4 min. T 1600: 1 min; T 3200: 2 min.
4. **Week 9 and week 10 as printed:** week 9 Q on Wed (set) and Sat (T + R); week 10 long run < 90 min. Week 7/9/11 R "set" (200+200+400 with jogs) as printed. These three were "not encoded" before.
5. **Phase IV as printed:** ET = 60 E + 20 T + 5 E + 10 T + 5 E + 5 T; TIR = 3×5 T + 3×3 I + 3×400 R; week 23 = 2×10 T (2 min) + 2×5 T (1 min); race week T = 3×1600 (2 min). TET keeps 60 min E between the T blocks.
6. **Strides as printed:** on the days the table marks (6ST / 8ST), none where it marks none; duration 15 s (p300 gives 10–15 s; Phases II–IV print no duration).
7. **Drop today's [CHOSEN] rules that contradict the book** (owner 2026-12-14, B7, C6): no cap of TET/ET/M/M60 by the long run; no race week ≤ 60% of the peak; race-week T is 3×1600 as printed.
8. **Volume as the book says** (B1–B3): no 110 km peak cap for 6 runs (only the book's 129 km, and never below the runner's current km); no 10% step cap (only +1.6 km per run, ≤ 16 km); no step when the start is above 80 km/week. HM only: `VOLUME` is shared with FM, so the HM path gets its own values; FM waits for Plan 2e.
9. **Rests and reps** (C8, C9): I rest as printed (3 min jog for 1000 m); rep length by pace only where the cell names none.

Kept (already owner-approved, not in the book or user input): runs/week 3–6 (table cells dropped by the existing 3/4-run rules), 10-min warm-up, week 23 = 85% of the peak, the HM block thresholds, EMT ≥ 3 days before L22 when the long-run day forces it.

Tests first, per cell: a test per book cell checks shape, rest and caps for VDOT 52 at 80 km; the 960-case grid stays.
Files: `rules.ts` (HM_WEEKS, HM_SESSIONS, labels), `plan/hm/sessions.ts`, `plan/hm/generate.ts` (strides by day), tests under `test/plan/hm/`, `docs/research/daniels-rules.md`.

## Photo check (p302–311, 2026-12-14)

Done; notes in `docs/research/book-notes/ch13-summary.md` §9. What it settled:
- Week 7 Fri is **one** 1600 m T + 4×200 R; the R count of "200 R / 400 R" and the T rep count of "repeated 3200 / 1600" are not printed → filled by the book caps (R 5%, ≤ 6 sets; T ≤ 10%).
- The ½ / ⅓ combo rule sits in the Phase IV intro (p308): it sizes TIR only where a cell gives no amount; cells with fixed amounts (4×200 R, 6×200 R, 1600 T, 20 min T, 5–6 km T) are run as printed.
- Strides days per week are known (see notes); the duration is only on p300 (10–15 s, Phase I).
- p302: the volume step every 4 weeks applies only when the start is ≤ 80 km/week (the app steps above 80 too).
- Race week T: half the usual 1600 m reps, at most 3–4 (p309) → the race-week table's 3×1600 stands.

Rules the app uses that are not in the book: `docs/superpowers/plans/2026-12-14-hm-rules-outside-book.md` (owner review).

## Owner decisions (2026-12-14)

- Rules outside the book: "Theo đề xuất" for every row of `2026-12-14-hm-rules-outside-book.md` (A3 and B6 kept).
- Strides 15 s (C7). Rules contradicting the book dropped (B7, C6). 
- Branch: continue on `feat/plan-2d-shared-rules-hm`, PR #30 (open, same feature) — Claude's call, say if you want a new PR.
- Still needed before coding: owner OK on this plan.
