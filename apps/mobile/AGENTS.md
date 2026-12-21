# apps/mobile (Expo)

Root `CLAUDE.md` and `docs/spec.md` rule here. This app is iPhone only.

## Expo has changed: do not trust your training data

Expo ships breaking changes every SDK release. Before writing code that touches an Expo, EAS or React Native API:

1. Read the major version of `expo` in `package.json`.
2. Read the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`.
3. For anything else, start from https://docs.expo.dev/llms.txt and follow its links; never answer from memory.

## Commands

- Add a package: `npx expo install <package>` (resolves SDK-compatible versions). Dev-only packages: move them to `devDependencies` after install.
- Checks: run `npm test`, `npm run typecheck` and `npm run lint` from the repo root. Do not use `npx expo lint`; lint is the root ESLint config.
- Diagnose: `npx expo-doctor`, `npx expo install --check`.

## Rules

- Routes live in `src/app/`; every file there is a screen, `_layout.tsx` files are navigators. Non-route code stays outside `src/app/`.
- `ios/` and `android/` are generated (Continuous Native Generation). Never create or edit them; configure native behavior in `app.json` and config plugins.
- The app uses native modules (Unistyles, later HealthKit), so it does not run in Expo Go. Use a development build: `npm run ios [-- --device <simulator>]` (Debug; Metro connects to it), then `npx expo start` for later JS changes. It builds for a generic simulator and installs that binary with `expo run:ios --binary`: no Apple account or signing certificate needed. A plain `npx expo run:ios --device <simulator>` asks for a certificate because of the Sign in with Apple entitlement. Release build for the E2E flows: `npm run e2e` (same route).

## Code structure

Rules: root `CLAUDE.md`, "UI code structure". Layout:

```
src/
  app/                      # Expo Router routes only: re-export screens
  screens/pace/
    PaceScreen.tsx          # UI only: reads usePaceScreen(), t() for static labels
    usePaceScreen.ts        # state, effects, core calls, formatted values, onX handlers
    PaceScreen.styles.ts    # StyleSheet.create((theme, rt) => ...) from react-native-unistyles
    __tests__/              # usePaceScreen.test.ts (renderHook), PaceScreen.test.tsx (real hook)
    components/<Name>/      # only if no other screen uses it or is planned to: same layout as core components,
                            # imports core ones from '@/components'; moves to src/components/ when a second screen uses it
  components/<Name>/        # shared components (also ones the plan reuses later, e.g. ResultForm, ZoneTable): <Name>.tsx + <Name>.styles.ts + __tests__/, variants for states;
                            # import siblings by relative path (not '..' / '@/components') to avoid barrel cycles
  components/index.ts       # barrel used by screens
  theme/                    # themes.ts (dark tokens, the only theme), unistyles.ts (StyleSheet.configure)
  i18n/                     # vi.ts (all strings), index.ts (init), i18next.d.ts (typing)
```

- `index.ts` imports `src/theme/unistyles`, then `src/i18n`, then `expo-router/entry`: `StyleSheet.configure` must run before any `StyleSheet.create`.
- Fonts: Bai Jamjuree is embedded by the `expo-font` plugin in `app.json` (native rebuild after changing it); use the PostScript names in `themes.ts`, never `fontWeight` with them.
- Metro uses `withUnistylesConfig` (`metro.config.js`); do not add the Unistyles Babel plugin as well.
- Variants: use the styles `useVariants` returns (`const s = styles.useVariants({...})`, then `s.x`); the original `styles` object is not changed (ESLint).
- Dark only. Theme tokens: `src/theme/themes.ts`; look, decisions and checklist: `docs/design-system/pace-plan/UI-RULES.md`. Build UI from `src/components` (`AppText`, `Button`, `ChipGroup`, `TextField`, `ZoneBadge`, `ScreenHeader`, `Section`, `ListRow`, `StatValue`); never style raw `Text`/`Pressable`/`TextInput` in a screen.
- After switching git branches, restart Metro with `npx expo start --clear`: its watcher can keep serving old code.
- Jest runs with the React Compiler on, as the shipped app does (`jest.config.js`). `react-native-unistyles/mocks` then `src/theme/unistyles.ts` in `setupFiles`. In tests styles resolve with the first theme, insets are 0 and variants are stripped: check variants and colors on the simulator or with Maestro, not Jest.
