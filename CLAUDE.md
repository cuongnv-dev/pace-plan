# PacePlan

iPhone app for amateur runners training for a half or full marathon.

User enters a recent race result -> app computes VDOT -> shows E/M/T/I/R paces -> generates a training plan to race day -> runs come from Apple Health sync in M2 (no manual log) -> core evaluates runs and plan feasibility -> opt-in AI coach explains and proposes changes.

Spec: docs/spec.md. Read it before any feature work.
Anything outside the steps of the current milestone in spec section 5 goes to the backlog (section 13). Do not build it.
Training rules and their sources: docs/research/daniels-rules.md. Every threshold lives in packages/core/src/rules.ts with its source label.

## Repo map

- apps/mobile: Expo app (screens, navigation, Supabase client, components, hooks, ...)
- apps/web: static site (Vite) that introduces the app; runs the real core and reuses the app's texts and legal pages
- packages/core: pure Typescript, no UI or Supabase import. VDOT, pace, plan generation, run evaluation, plan feasibility, agent proposal validation live here.
- supabase/: migration and RLS policies
- docs/: spec and other docs for agents; docs/research/: training-rule research
- docs/design-system/: UI design system from skill ui-ux-pro-max (rules in docs/spec.md section 10, "UI design")

## Commands

- Test: `npm test`
- Type check: `npm run typecheck`
- Lint: `npm run lint`

  Before saying a task is done, run all three and fix any failure.

## How to work

- For any task bigger than one file: write a short plan first and wait for my OK
- Working on packages/core? Read docs/spec.md section 7 first and write tests first
- Small commits, one concern per PR, English commit messages
- When unsure about running/training logic, ask me. Do not invent training rules
- The AI coach (LLM) never computes paces or makes training rules: it only calls core functions, and its proposals go through core validation

## Rules

- Never commit secrets or .env files. Supabase key come from env vars
- Never change database schema or RLS policies without asking me
- Never disable a test or lint rule to make CI pass.

## UI code structure (apps/mobile)

Details and examples: apps/mobile/AGENTS.md. Rules marked (ESLint) are enforced by lint.

- Each screen is three files in `src/screens/<name>/`: `<Name>Screen.tsx` (UI only), `use<Name>Screen.ts` (state, effects, calls to core, formatted values, `onX` handlers), `<Name>Screen.styles.ts`. Route files in `src/app/` only re-export the screen.
- A screen file never imports `@paceplan/core` and never calls `useState`, `useEffect`, `useMemo`, `useCallback`, `useRef`, `useReducer`. (ESLint)
- UI may call `t()` for static labels; any text built from data comes from the hook, already formatted.
- Pure logic (calculations, validation, formatting) lives in `packages/core` or a `*.logic.ts` file of pure functions. The hook only glues state to those functions.
- Only `src/auth` (sign-in) and `src/data` (reads and writes) import the Supabase client; screens, hooks and components go through them. (ESLint)
- Styles use `StyleSheet` from `react-native-unistyles` in a `*.styles.ts` file, with theme tokens only. No inline style objects, no color literals in UI files. (ESLint)
- Build UI from the core components in `src/components/` (one folder each: component + `.styles.ts`, variants for its states). Core components may hold UI-only state (pressed, focus).
- `src/components/` holds shared components: used by more than one screen, or planned to be (check the plan, e.g. ResultForm and ZoneTable are reused by Plan 3). A component only one screen will ever use lives in `src/screens/<name>/components/`; move it to `src/components/` if a second screen needs it later.
- Do not write `useMemo`/`useCallback` by hand: the React Compiler is on. Only add one when a measurement shows the need.
- Split into three files only for screens and components with logic; a small static component is one file plus its styles.
- Tests: hook logic with `renderHook`; screens rendered with their real hook (never mock the screen hook), asserting what the user sees.

## Know agent mistakes
