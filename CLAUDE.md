# PacePlan

iPhone app for amateur runners training for a half or full marathon.

User enters a recent race result -> app computes VDOT -> shows E/M/T/I/R paces -> generates a training plan to race day -> user logs runs manually.

Spec: docs/spec.md. Read it before any feature work.
Anything outside the 6 steps in spec section 5 goes to the backlog (section 11). Do not build it.

## Repo map

- apps/mobile: Expo app (screens, navigation, Supabase client, components, hooks, ...)
- packages/core: pure Typescript, no UI or Supabase import. Vdot, pace, plan generation live here.
- supabase/: migration and RLS policies
- docs/: spec and other docs for agents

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

## Rules

- Never commit secrets or .env files. Supabase key come from env vars
- Never change database schema or RLS policies without asking me
- Never disable a test or lint rule to make CI pass.

## Know agent mistakes
