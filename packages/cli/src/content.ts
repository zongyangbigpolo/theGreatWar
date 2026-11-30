import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { z } from 'zod';
import {
  BattleSchema,
  SourcesFileSchema,
  WarSchema,
  checkContent,
  type Battle,
  type Issue,
  type Source,
  type War,
} from '@tgw/core';

export const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

export interface Content {
  wars: War[];
  battles: Battle[];
  sources: Source[];
}

function yamlFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))
    .sort()
    .map((f) => join(dir, f));
}

function parseFile<S extends z.ZodType>(file: string, schema: S, root: string, issues: Issue[]): z.infer<S> | undefined {
  const where = relative(root, file);
  let data: unknown;
  try {
    data = parse(readFileSync(file, 'utf8'));
  } catch (e) {
    issues.push({ where, message: `YAML error: ${(e as Error).message}` });
    return undefined;
  }
  const result = schema.safeParse(data);
  if (!result.success) {
    for (const i of result.error.issues) issues.push({ where: `${where} ${i.path.join('.')}`, message: i.message });
    return undefined;
  }
  return result.data;
}

export function loadContent(root = REPO_ROOT): { content: Content; issues: Issue[] } {
  const issues: Issue[] = [];
  const dir = join(root, 'content');
  const sources = parseFile(join(dir, 'sources.yaml'), SourcesFileSchema, root, issues) ?? [];
  const wars = yamlFiles(join(dir, 'wars')).flatMap((f) => parseFile(f, WarSchema, root, issues) ?? []);
  const battles: Battle[] = [];
  for (const f of yamlFiles(join(dir, 'battles'))) {
    const b = parseFile(f, BattleSchema, root, issues);
    if (!b) continue;
    const expected = f.split('/').pop()!.replace(/\.ya?ml$/, '');
    if (b.id !== expected) issues.push({ where: relative(root, f), message: `id "${b.id}" must match the file name "${expected}"` });
    battles.push(b);
  }
  const content = { wars, battles, sources };
  if (issues.length === 0) issues.push(...checkContent(content));
  return { content, issues };
}

export function jsonSchemas(): Record<string, string> {
  const out = (schema: z.ZodType) => `${JSON.stringify(z.toJSONSchema(schema, { io: 'input' }), null, 2)}\n`;
  return {
    'battle.schema.json': out(BattleSchema),
    'war.schema.json': out(WarSchema),
    'sources.schema.json': out(SourcesFileSchema),
  };
}

export function checkLocales(root = REPO_ROOT): Issue[] {
  const read = (lang: string) => JSON.parse(readFileSync(join(root, 'locales', `${lang}.json`), 'utf8')) as Record<string, string>;
  const zh = read('zh');
  const en = read('en');
  const issues: Issue[] = [];
  for (const k of Object.keys(zh)) if (!en[k]?.trim()) issues.push({ where: 'locales/en.json', message: `missing "${k}"` });
  for (const k of Object.keys(en)) if (!zh[k]?.trim()) issues.push({ where: 'locales/zh.json', message: `missing "${k}"` });
  return issues;
}
