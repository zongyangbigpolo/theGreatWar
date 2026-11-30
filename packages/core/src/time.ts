import type { Lang } from './text';

/**
 * Historical dates are written as `[-]YYYY-MM-DD` or `[-]YYYY-MM-DDTHH:MM` in the
 * proleptic Gregorian calendar. Negative years are BCE in historians' numbering
 * (there is no year 0): `-216-08-02` is 2 August 216 BCE.
 *
 * Internally a date becomes "timeline seconds" since 1970-01-01T00:00 (local battle
 * time, no time zones). This avoids JavaScript Date and engine clocks, which handle
 * BCE dates poorly.
 */
export interface HistDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  hasTime: boolean;
}

export const HIST_DATE_RE = /^(-?)(\d{1,4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/;

const DAY = 86_400;

function daysFromCivil(astroYear: number, month: number, day: number): number {
  const y = month <= 2 ? astroYear - 1 : astroYear;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146_097 + doe - 719_468;
}

function civilFromDays(z: number): { astroYear: number; month: number; day: number } {
  const zz = z + 719_468;
  const era = Math.floor(zz / 146_097);
  const doe = zz - era * 146_097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp < 10 ? mp + 3 : mp - 9;
  const y = yoe + era * 400;
  return { astroYear: month <= 2 ? y + 1 : y, month, day };
}

function daysInMonth(astroYear: number, month: number): number {
  return daysFromCivil(month === 12 ? astroYear + 1 : astroYear, month === 12 ? 1 : month + 1, 1) - daysFromCivil(astroYear, month, 1);
}

const toAstro = (year: number) => (year < 0 ? year + 1 : year);
const fromAstro = (astro: number) => (astro <= 0 ? astro - 1 : astro);

export function parseHistDate(value: string): HistDateParts | null {
  const m = HIST_DATE_RE.exec(value);
  if (!m) return null;
  const year = Number(m[2]) * (m[1] ? -1 : 1);
  const month = Number(m[3]);
  const day = Number(m[4]);
  const hasTime = m[5] !== undefined;
  const hour = hasTime ? Number(m[5]) : 0;
  const minute = hasTime ? Number(m[6]) : 0;
  if (year === 0 || month < 1 || month > 12 || day < 1) return null;
  if (day > daysInMonth(toAstro(year), month)) return null;
  if (hour > 23 || minute > 59) return null;
  return { year, month, day, hour, minute, hasTime };
}

export function histDateToSeconds(value: string): number {
  const p = parseHistDate(value);
  if (!p) throw new Error(`Invalid historical date: "${value}"`);
  return daysFromCivil(toAstro(p.year), p.month, p.day) * DAY + p.hour * 3600 + p.minute * 60;
}

export function secondsToParts(seconds: number): HistDateParts {
  const days = Math.floor(seconds / DAY);
  const rest = seconds - days * DAY;
  const { astroYear, month, day } = civilFromDays(days);
  return {
    year: fromAstro(astroYear),
    month,
    day,
    hour: Math.floor(rest / 3600),
    minute: Math.floor((rest % 3600) / 60),
    hasTime: true,
  };
}

const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export type TimePrecision = 'day' | 'hour';

export function formatSeconds(seconds: number, lang: Lang, precision: TimePrecision = 'day'): string {
  const p = secondsToParts(seconds);
  const hhmm = `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
  if (lang === 'zh') {
    const y = p.year < 0 ? `前${-p.year}` : `${p.year}`;
    const date = `${y}年${p.month}月${p.day}日`;
    return precision === 'hour' ? `${date} ${hhmm}` : date;
  }
  const y = p.year < 0 ? `${-p.year} BCE` : `${p.year}`;
  const date = `${p.day} ${EN_MONTHS[p.month - 1]} ${y}`;
  return precision === 'hour' ? `${date}, ${hhmm}` : date;
}

export function formatPeriod(start: number, end: number, lang: Lang): string {
  return `${formatSeconds(start, lang)} – ${formatSeconds(end, lang)}`;
}

/** Inverse of histDateToSeconds, rounded down to the minute (time omitted at midnight). */
export function secondsToHistDate(seconds: number): string {
  const p = secondsToParts(Math.floor(seconds / 60) * 60);
  const y = p.year < 0 ? `-${-p.year}` : String(p.year);
  const date = `${y}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
  if (p.hour === 0 && p.minute === 0) return date;
  return `${date}T${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}
