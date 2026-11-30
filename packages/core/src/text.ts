export type Lang = 'zh' | 'en';

export const LANGS: readonly Lang[] = ['zh', 'en'];

export interface I18nText {
  zh: string;
  en: string;
}

export function tr(text: I18nText | undefined, lang: Lang): string {
  if (!text) return '';
  return text[lang] || text.zh || text.en;
}

/** Resolves a value that is either a language-neutral string or a bilingual pair. */
export function trMaybe(value: string | I18nText | undefined, lang: Lang): string {
  if (value === undefined) return '';
  return typeof value === 'string' ? value : tr(value, lang);
}

export function parseLang(value: string | null | undefined, fallback: Lang = 'zh'): Lang {
  if (!value) return fallback;
  const v = value.toLowerCase();
  if (v.startsWith('en')) return 'en';
  if (v.startsWith('zh')) return 'zh';
  return fallback;
}
