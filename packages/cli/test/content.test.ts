import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileBattle } from '@tgw/core';
import { REPO_ROOT, checkLocales, jsonSchemas, loadContent } from '../src/content';

describe('repository content', () => {
  const { content, issues } = loadContent();

  it('passes schema, cross-reference and chronology checks', () => {
    expect(issues).toEqual([]);
  });

  it('has matching UI strings in every language', () => {
    expect(checkLocales()).toEqual([]);
  });

  it('compiles every battle into a scene', () => {
    for (const b of content.battles) {
      const scene = compileBattle(b, content.sources);
      expect(scene.range.end).toBeGreaterThanOrEqual(scene.range.start);
    }
  });

  it('keeps the committed JSON Schemas in sync (run `pnpm schema`)', () => {
    for (const [name, text] of Object.entries(jsonSchemas())) {
      expect(readFileSync(join(REPO_ROOT, 'schema', name), 'utf8')).toBe(text);
    }
  });
});
