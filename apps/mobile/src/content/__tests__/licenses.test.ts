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

  it('has a license text for each, or the license, its holder and the repository when the package ships no file', () => {
    expect(body('react')).toContain('Permission is hereby granted');
    expect(body('expo-router')).toBe(body('expo')); // the same repository
    expect(body('react-native-unistyles')).toBe('MIT\nCopyright (c) Jacek Pudysz\nhttps://github.com/jpudysz/react-native-unistyles');
    for (const { heading, body: text } of licenses) expect([heading, /copyright/i.test(text)]).toEqual([heading, true]);
  });

  it('holds the license files as installed', () => {
    const fs = jest.requireActual('fs'); // the app has no node types
    const files = Object.keys(dependencies).flatMap((name) =>
      [`node_modules/${name}/LICENSE`, `../../node_modules/${name}/LICENSE`].filter((file) => fs.existsSync(file)).slice(0, 1).map((file) => ({ name, file })),
    );
    expect(files.length).toBeGreaterThan(20);
    for (const { name, file } of files) expect(body(name)).toContain(fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n').trim());
  });

  it('has both licenses of the font package', () => {
    expect(body('@expo-google-fonts/bai-jamjuree')).toContain('MIT License');
    expect(body('@expo-google-fonts/bai-jamjuree')).toContain('SIL OPEN FONT LICENSE');
  });
});
