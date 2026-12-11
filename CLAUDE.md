# PacePlan

iPhone app for amateur runners training for a half or full marathon.

User enters a recent race result -> app computes VDOT -> shows E/M/T/I/R paces -> generates a training plan to race day -> user logs runs (manual in M1, Apple Health in M2) -> core evaluates runs and plan feasibility -> opt-in AI coach explains and proposes changes.

Spec: docs/spec.md. Read it before any feature work.
Anything outside the steps of the current milestone in spec section 5 goes to the backlog (section 13). Do not build it.
Training rules and their sources: docs/research/daniels-rules.md. Every threshold lives in packages/core/src/rules.ts with its source label.

## Repo map

- apps/mobile: Expo app (screens, navigation, Supabase client, components, hooks, ...)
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

## Know agent mistakes
