import { dependencies } from '../../../package.json';
import licenses from '../licenses.json';

// By path: several packages do not export their package.json.
const installedVersion = (name: string): string => {
  try {
    return jest.requireActual(`../../../node_modules/${name}/package.json`).version;
  } catch {
    return jest.requireActual(`../../../../../node_modules/${name}/package.json`).version;
  }
};
const body = (name: string) => licenses.find((l) => l.heading.startsWith(`${name} `))?.body;

describe('licenses.json', () => {
  // Fails when a dependency changed: run `npm run licenses --workspace apps/mobile`.
  it('holds every direct dependency with its installed version', () => {
    const names = Object.keys(dependencies).filter((name) => name !== '@paceplan/core');
    expect(licenses.map((l) => l.heading)).toEqual(names.map((name) => `${name} ${installedVersion(name)}`));
  });

  it('has a license text, or the license name and the repository when the package ships no file', () => {
    expect(body('react')).toContain('Permission is hereby granted');
    expect(body('expo-router')).toBe('MIT\nhttps://github.com/expo/expo.git');
    expect(body('react-native-unistyles')).toBe('MIT\nhttps://github.com/jpudysz/react-native-unistyles');
  });

  it('has both licenses of the font package', () => {
    expect(body('@expo-google-fonts/bai-jamjuree')).toContain('MIT License');
    expect(body('@expo-google-fonts/bai-jamjuree')).toContain('SIL OPEN FONT LICENSE');
  });
});
