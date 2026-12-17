// Writes src/content/licenses.json: one section per direct dependency, from the installed packages only.
import fs from 'node:fs';
import path from 'node:path';

const APP = path.resolve(import.meta.dirname, '..');
const MODULES = [path.join(APP, 'node_modules'), path.resolve(APP, '../../node_modules')];
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

// Expo's packages share one repository and its license; not every one ships the file.
const EXPO = 'https://github.com/expo/expo.git';
const licenseText = (dir) =>
  fs
    .readdirSync(dir)
    .filter((file) => /^licen[sc]e/i.test(file))
    .sort()
    .map((file) => fs.readFileSync(path.join(dir, file), 'utf8').replaceAll('\r\n', '\n').trim())
    .join('\n\n');
const find = (name) => MODULES.map((modules) => path.join(modules, name)).find((d) => fs.existsSync(d));

const sections = Object.keys(readJson(path.join(APP, 'package.json')).dependencies)
  .filter((name) => name !== '@paceplan/core')
  .map((name) => {
    const dir = find(name);
    if (!dir) throw new Error(`${name} is not installed: run npm install first`);
    const { version, license, author, repository } = readJson(path.join(dir, 'package.json'));
    const url = (repository?.url ?? repository)?.replace(/^git\+/, '');
    const text = licenseText(dir) || (url === EXPO && licenseText(find('expo')));
    const holder = (author?.name ?? author)?.replace(/ <.*/, ''); // without the email and the site
    return { heading: `${name} ${version}`, body: text || [license, holder && `Copyright (c) ${holder}`, url].filter(Boolean).join('\n') };
  });

fs.writeFileSync(path.join(APP, 'src/content/licenses.json'), `${JSON.stringify(sections, null, 2)}\n`);
