const preset = require('jest-expo/jest-preset');

const JS_FILES = '\\.[jt]sx?$';
const [babelJest, options] = preset.transform[JS_FILES];

module.exports = {
  preset: 'jest-expo',
  // The React Compiler is on, as in the shipped app (app.json, experiments.reactCompiler): it can keep a value the plain code reads again.
  transform: { [JS_FILES]: [babelJest, { ...options, caller: { ...options.caller, supportsReactCompiler: true } }] },
  globalSetup: '<rootDir>/jest.global-setup.ts',
  setupFiles: ['react-native-unistyles/mocks', '<rootDir>/src/theme/unistyles.ts', '<rootDir>/src/i18n/index.ts'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
};
