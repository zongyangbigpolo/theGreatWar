import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { compileBattle, compileCatalog, type Issue } from '@tgw/core';
import { REPO_ROOT, checkLocales, jsonSchemas, loadContent } from './content';
import { buildHydro } from './hydro';

function report(issues: Issue[]): boolean {
  for (const i of issues) console.error(`✗ ${i.where}: ${i.message}`);
  return issues.length === 0;
}

function validate() {
  const { content, issues } = loadContent();
  const ok = report([...issues, ...checkLocales()]);
  if (!ok) process.exit(1);
  console.log(`✓ ${content.battles.length} battles, ${content.wars.length} wars, ${content.sources.length} sources valid`);
  return content;
}

function compile(outDir: string) {
  const content = validate();
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(join(outDir, 'battles'), { recursive: true });
  writeFileSync(join(outDir, 'catalog.json'), JSON.stringify(compileCatalog(content.wars, content.battles)));
  for (const b of content.battles) {
    writeFileSync(join(outDir, 'battles', `${b.id}.json`), JSON.stringify(compileBattle(b, content.sources)));
  }
  const hydro = join(REPO_ROOT, 'content', 'basemap', 'hydro.json');
  if (existsSync(hydro)) copyFileSync(hydro, join(outDir, 'hydro.json'));
  console.log(`✓ wrote ${relative(REPO_ROOT, outDir)}`);
}

const TEMPLATE = (id: string) => `# yaml-language-server: $schema=../../schema/battle.schema.json
id: ${id}
name: { zh: 待填写, en: TODO }
summary: { zh: 待填写, en: TODO }
location: { zh: 待填写, en: TODO }
period: { start: 1900-01-01, end: 1900-01-02 }
camera: { lon: 116.4, lat: 39.9, height: 200000, pitch: -50 }
sides:
  - { id: side-a, name: { zh: 甲方, en: Side A }, color: "#c0392b" }
  - { id: side-b, name: { zh: 乙方, en: Side B }, color: "#2c3e50" }
result: { zh: 待填写, en: TODO }
places: []
movements: []
phases:
  - at: 1900-01-01
    title: { zh: 待填写, en: TODO }
    text: { zh: 待填写, en: TODO }
sources:
  - { ref: todo }
`;

function newBattle(id: string | undefined) {
  if (!id || !/^-?[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) {
    console.error('usage: pnpm new:battle <kebab-case-id>, e.g. 1815-waterloo');
    process.exit(1);
  }
  const file = join(REPO_ROOT, 'content', 'battles', `${id}.yaml`);
  if (existsSync(file)) {
    console.error(`✗ ${relative(REPO_ROOT, file)} already exists`);
    process.exit(1);
  }
  writeFileSync(file, TEMPLATE(id));
  console.log(`✓ created ${relative(REPO_ROOT, file)}`);
}

function writeSchemas() {
  const dir = join(REPO_ROOT, 'schema');
  mkdirSync(dir, { recursive: true });
  for (const [name, text] of Object.entries(jsonSchemas())) writeFileSync(join(dir, name), text);
  console.log(`✓ wrote ${relative(REPO_ROOT, dir)}/*.schema.json`);
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'validate') validate();
else if (cmd === 'compile') compile(arg ?? join(REPO_ROOT, 'apps', 'web', 'public', 'data'));
else if (cmd === 'new') newBattle(arg);
else if (cmd === 'schema') writeSchemas();
else if (cmd === 'hydro') buildHydro(join(REPO_ROOT, 'content', 'basemap')).then((f) => console.log(`✓ wrote ${relative(REPO_ROOT, f)}`));
else {
  console.error('usage: tgw <validate|compile [outDir]|new <id>|schema|hydro>');
  process.exit(1);
}
