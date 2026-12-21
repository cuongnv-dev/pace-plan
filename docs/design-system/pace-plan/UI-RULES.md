# PacePlan UI rules

The owner's reference screens decide the look. `MASTER.md` (ui-ux-pro-max) is kept as a record; its colors, font and landing pattern are not used. The skill is still used to look up UX rules and to run its pre-delivery checklist. Tokens: `apps/mobile/src/theme/themes.ts`.

## 1. Look

- **References (owner's picks, 11/12/2026):** a sports-watch companion app (black background, grey grouped cards, condensed numbers, plan-creation flow) and a dark running-app concept with a lime accent (brand color).
- **Keep:**
  - pure black background, grey cards with no border or shadow, iOS grouped lists with inset hairlines;
  - large left-aligned title with a muted description below;
  - big condensed numbers with a smaller unit and a muted label below;
  - one brand color (lime) for the primary action and the current selection only;
  - action buttons pinned at the bottom of the screen (see Decisions, "Action buttons").
- **Avoid:** colored gradients and hero images, emoji as icons, a second accent color, text on lime other than black.

## 2. Decisions

| Topic | Decision | Why |
|---|---|---|
| Mode | Dark only (`userInterfaceStyle: "dark"`, one Unistyles theme) | Owner choice; all references are dark |
| Brand color | Lime `accent`, black `onAccent` | Owner choice; red rejected |
| Fonts | Bai Jamjuree (Regular, SemiBold, Bold) for text, embedded with the `expo-font` config plugin; DIN Condensed Bold (ships with iOS) for big numbers and units only | Owner picked Bai Jamjuree from a side-by-side trial with SF Pro, Space Mono (Vietnamese marks fall back) and Noto Sans; DIN may lack Vietnamese marks, so never for words |
| Zones | One distinct hue each, letter always shown (`ZoneBadge`, also in the week strip and the plan rows): E cyan, M purple, T yellow, I orange, R pink. The race has no zone: a checkered flag on white | Tell zones apart; no lime (brand) or red (danger) |
| Planned and run km | Planned km `muted`, run km `text` (white), in the week's header and in the plan rows | Two numbers under each other, or one on a rest day, say which they are |
| Danger | Coral red, always with text | Errors |
| Warning | Yellow, same family as zone T, always with its text and never inside a zone row | No free hue left; accepted overlap |
| Selection | Lime pill with black text; a large card (plan choice) gets a 2pt lime border and a filled radio mark | Not shown by weight alone |
| Action buttons | Every screen action button (primary, and secondary when present) is full width and pinned at the bottom, above the home indicator / tab bar, outside the scroll view; content scrolls behind it and the keyboard pushes it up, right above the keys (`ActionBar`). A form's button is disabled until the form is valid; a field shows its error 1 s after the last key, a date or chip at once, an unanswered question shows none (owner 2026-12-16). Exceptions: the update banner on Today keeps its small grey button in the banner (owner 2026-12-20); "Thử lại" after a failed load stands with its message in the middle of the screen (`StatusView`) | Owner rule, as in the reference screens; reachable with the thumb, always visible |
| Dynamic Type | All text grows at most 1.5x (`maxFontScale` in `themes.ts`, applied in `AppText`/`TextField`/`ZoneBadge`); native SwiftUI views use `dynamicTypeSize({ max: 'xxxLarge' })`. From 1.3x, or on a screen narrower than 360 pt (`narrowScreen`: Display Zoom on a small iPhone is 320 pt) at any text size, side-by-side rows (`ListRow`, date row, plan row, run row) stack: label above, value below | Owner 2026-12-11: layouts are checked up to one size only; a lower cap would take larger text from users who only raised it a little |
| System bars | iOS 26 and later draw the tab bar (glass) and the blur under the status bar themselves: leave them. Before that, the app gives the tab bar the `surface` color with `textMuted` labels, and puts the `bg` color under the status bar (`systemDrawsBars`) | Scrolled text showed through both bars on iOS 18 |

## 3. Components (`apps/mobile/src/components`)

`AppText` (variants title, headline, body, caption, number, display, unit; tones muted, accent, danger, warning, link, onAccent), `Button` (primary lime, secondary grey, danger for destructive actions; `loading` shows a spinner while its request runs), `Loading` (spinner with a label), `StatusView` (a screen that loads or failed), `ActionBar` (the pinned buttons), `ChipGroup` (pick one: distance, difficulty), `TextField` (label, hint, error, focus outline), `DateField` (a date with its picker), `FieldError` (the error line under a field), `ResultForm` (distance, time and date of a result: calculator and new result), `FormScrollView` (the scroll view of every form: keeps the focused field and its hint above the buttons), `ZoneBadge` (zone letter, or the race flag), `StatusBarBackground` (once, in the root layout), `ScreenHeader`, `Section` + `ListRow` (grouped list), `StatValue` (number + unit + label), `ZoneTable` (the five paces), `SessionCard` (a session with its steps and paces), `Checkbox` (a labelled tick box, role checkbox), `PersonalFields` (the personal-data fields shared by the plan profile and the Profile tab), `TextLink` (an underlined link with a 44 pt touch area).

Backlog until a screen needs them: iOS-style segmented control (km / miles), link button, zone bar with percentage, charts.

## 4. Per screen

1. Read the spec for the screen and open the reference screens.
2. Look up 2–4 ui-ux-pro-max queries (`--stack react-native`, `--domain ux`), one topic each; write them in the task report.
3. Build only from tokens and core components.
4. Screenshot on the simulator, put it next to the reference, run the checklist below.

## 5. Checklist

- [ ] Only tokens and core components; no hex in UI files (ESLint).
- [ ] Text contrast ≥ 4.5:1, outlines and controls ≥ 3:1 (`themes.test.ts` covers every text pair and the input outline).
- [ ] Touch targets ≥ 44pt (exception: the days of the week strip below 360 pt, where seven cannot each be 44 pt wide inside the margins; they are 41 pt wide at 320 pt and stay over 44 pt high); pressed and disabled states visible.
- [ ] Action buttons pinned at the bottom, outside the scroll view, still visible with the keyboard open.
- [ ] Zone letter shown next to every zone color.
- [ ] Side-by-side rows stack below 360 pt.
- [ ] Loading, empty and error states.
- [ ] Dynamic Type at ~130% (xxxLarge) and at the 1.5x cap (any AX size) does not clip; Vietnamese marks not cut.
- [ ] VoiceOver reads each row and stat as one phrase; errors are announced.

## 6. Lookups done for this design

```bash
S=.claude/skills/ui-ux-pro-max/scripts/search.py
python3 $S "running training plan app dark premium stats cards vibrant accent" --design-system --stack react-native -p "Pace Plan" --density 6 --motion 3 --variance 3  # rejected: orange/green, landing pattern
python3 $S "card list stats" --stack react-native -n 4            # no match
python3 $S "segmented control tabs selection" --domain ux -n 4    # chips need role + selected state
python3 $S "touch target dynamic type" --domain ux -n 3           # 44pt, Dynamic Type
```
