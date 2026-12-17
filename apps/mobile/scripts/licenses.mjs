// Writes src/content/licenses.json: one section per direct dependency, from the installed packages only.
import fs from 'node:fs';
import path from 'node:path';

const APP = path.resolve(import.meta.dirname, '..');
const MODULES = [path.join(APP, 'node_modules'), path.resolve(APP, '../../node_modules')];
const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

const sections = Object.keys(readJson(path.join(APP, 'package.json')).dependencies)
  .filter((name) => name !== '@paceplan/core')
  .map((name) => {
    const dir = MODULES.map((modules) => path.join(modules, name)).find((d) => fs.existsSync(d));
    if (!dir) throw new Error(`${name} is not installed: run npm install first`);
    const { version, license, repository } = readJson(path.join(dir, 'package.json'));
    const texts = fs
      .readdirSync(dir)
      .filter((file) => /^licen[sc]e/i.test(file))
      .sort()
      .map((file) => fs.readFileSync(path.join(dir, file), 'utf8').replaceAll('\r\n', '\n').trim());
    const url = (repository?.url ?? repository)?.replace(/^git\+/, '');
    return { heading: `${name} ${version}`, body: texts.length ? texts.join('\n\n') : `${license}\n${url}` };
  });

fs.writeFileSync(path.join(APP, 'src/content/licenses.json'), `${JSON.stringify(sections, null, 2)}\n`);
