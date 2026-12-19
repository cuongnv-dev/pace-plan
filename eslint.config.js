import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactNative from 'eslint-plugin-react-native';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const mobileSrc = 'apps/mobile/src/**/*.{ts,tsx}';
const mobileUi = ['apps/mobile/src/{app,screens,components}/**/*.tsx'];
const rnStyleSheet = { name: 'react-native', importNames: ['StyleSheet'], message: 'Use StyleSheet from react-native-unistyles in a *.styles.ts file.' };
const screenHooks = ['useState', 'useReducer', 'useEffect', 'useLayoutEffect', 'useMemo', 'useCallback', 'useRef', 'useTransition', 'useOptimistic', 'useActionState', 'useSyncExternalStore', 'useDeferredValue'];
const screenHookMessage = 'Move state and effects into the screen hook (use<Name>Screen).';
// Unistyles Metro integration: useVariants returns the styles to use; the original object is not changed.
// A later block that sets no-restricted-syntax replaces earlier options: every such block must include unusedVariants.
// Only src/auth (sign-in) and src/data (reads and writes) talk to Supabase; screens, hooks and components go through them.
const supabaseClient = {
  group: ['@/auth/supabase', '**/auth/supabase', '@supabase/supabase-js'],
  message: 'Read and write data through src/data (sign-in through src/auth), not the Supabase client.',
};
// Only src/monitoring may import the Sentry and PostHog SDKs: it decides what leaves the phone (spec 7.10).
// Every block that sets no-restricted-imports replaces the earlier ones, so each must list monitoringSdk and supabaseClient as it needs them.
const monitoringSdk = {
  group: ['@sentry/react-native', '@sentry/react-native/*', 'posthog-react-native', 'posthog-react-native/*'],
  message: 'Report errors and count events through src/monitoring, not the SDK.',
};
const unusedVariants = {
  selector: "ExpressionStatement > CallExpression[callee.property.name='useVariants']",
  message: 'Use the styles returned by useVariants: const s = styles.useVariants(...).',
};

export default tseslint.config(
  {
    ignores: ['**/node_modules/**', '**/dist/**', '**/.expo/**', '.claude/**', '.superpowers/**', 'apps/mobile/ios/**', 'apps/mobile/android/**'],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,

  // CommonJS config files (metro, babel, jest)
  {
    files: ['**/*.config.js'],
    ignores: ['eslint.config.js'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },

  // Node scripts (ES modules)
  { files: ['apps/mobile/scripts/*.mjs'], languageOptions: { globals: globals.node } },

  // Unistyles theme typing needs `interface X extends Y {}` (declaration merging); the rule allows exactly this via an option.
  {
    files: ['apps/mobile/src/theme/unistyles.ts'],
    rules: { '@typescript-eslint/no-empty-object-type': ['error', { allowInterfaces: 'with-single-extends' }] },
  },

  // Hooks rules, including React Compiler checks
  { files: [mobileSrc], ...reactHooks.configs.flat['recommended-latest'] },

  // Styles: Unistyles only, no inline style objects or raw colors (UI code structure rules, CLAUDE.md)
  {
    files: [mobileSrc],
    rules: {
      'no-restricted-imports': ['error', { paths: [rnStyleSheet], patterns: [supabaseClient, monitoringSdk] }],
      'no-restricted-syntax': ['error', unusedVariants],
    },
  },
  // The two layers allowed to use the client, and tests that mock it
  {
    files: ['apps/mobile/src/{auth,data}/**/*.{ts,tsx}', 'apps/mobile/src/**/__tests__/**', 'apps/mobile/src/**/__mocks__/**'],
    rules: { 'no-restricted-imports': ['error', { paths: [rnStyleSheet], patterns: [monitoringSdk] }] },
  },
  // The one layer allowed to use the SDKs
  {
    files: ['apps/mobile/src/monitoring/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': ['error', { paths: [rnStyleSheet], patterns: [supabaseClient] }] },
  },
  {
    files: mobileUi,
    plugins: { 'react-native': reactNative },
    rules: {
      'react-native/no-inline-styles': 'error',
      'react-native/no-color-literals': 'error',
    },
  },
  {
    // no-color-literals only sees react-native's StyleSheet, so catch color strings in Unistyles style files directly
    files: ['apps/mobile/src/**/*.styles.ts'],
    rules: {
      'no-restricted-syntax': ['error', unusedVariants, { selector: 'Literal[value=/^(#|rgba?\\(|hsla?\\()/i]', message: 'Use a theme color token.' }],
    },
  },

  // Screens and routes are UI only: data and logic come from the screen's hook
  {
    files: ['apps/mobile/src/screens/**/*Screen.tsx', 'apps/mobile/src/app/**/*.tsx'],
    ignores: ['**/_layout.tsx', '**/__tests__/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [rnStyleSheet, { name: 'react', importNames: screenHooks, message: screenHookMessage }],
          patterns: [{ group: ['@paceplan/core', '@paceplan/core/*'], message: 'Screens get data from their use<Name>Screen hook.' }, supabaseClient, monitoringSdk],
        },
      ],
      'no-restricted-syntax': [
        'error',
        unusedVariants,
        { selector: `CallExpression[callee.property.name=/^(${screenHooks.join('|')})$/]`, message: screenHookMessage },
      ],
    },
  },
);
