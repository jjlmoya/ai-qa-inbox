import { readFileSync } from 'node:fs';

const tag = process.argv[2];
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;

if (tag !== `v${version}`) {
  throw new Error(`Release tag ${tag} does not match package version ${version}`);
}

const changelog = readFileSync('CHANGELOG.md', 'utf8').split(/\r?\n/);
const heading = changelog.findIndex((line) => line.startsWith(`## [${version}]`));

if (heading < 0) {
  throw new Error(`Missing changelog entry for ${version}`);
}

let nextHeading = changelog.findIndex((line, index) => index > heading && line.startsWith('## ['));
if (nextHeading < 0) nextHeading = changelog.length;

const notes = changelog.slice(heading + 1, nextHeading).join('\n').trim();
if (!notes) throw new Error(`Changelog entry for ${version} has no release notes`);

process.stdout.write(`${notes}\n`);
