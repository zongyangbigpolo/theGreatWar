import type { Lang } from '@tgw/core';

export type UiStrings = Record<string, string>;

export class Strings {
  constructor(private readonly table: Record<Lang, UiStrings>, public lang: Lang) {}

  t(key: string, vars: Record<string, string | number> = {}): string {
    const raw = this.table[this.lang][key] ?? this.table.zh[key] ?? key;
    return raw.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
  }
}
