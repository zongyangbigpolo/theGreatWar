import { describe, expect, it } from 'vitest';
import { formatSeconds, histDateToSeconds, parseHistDate, secondsToHistDate, secondsToParts } from '../src/time';

describe('historical dates', () => {
  it('matches the Unix epoch for modern dates', () => {
    expect(histDateToSeconds('1970-01-01')).toBe(0);
    expect(histDateToSeconds('1938-04-07T06:30')).toBe(Date.UTC(1938, 3, 7, 6, 30) / 1000);
  });

  it('round-trips BCE dates without a year 0', () => {
    const t = histDateToSeconds('-216-08-02');
    expect(secondsToParts(t)).toMatchObject({ year: -216, month: 8, day: 2 });
    expect(histDateToSeconds('1-01-01') - histDateToSeconds('-1-12-31')).toBe(86_400);
  });

  it('rejects impossible dates', () => {
    expect(parseHistDate('0-01-01')).toBeNull();
    expect(parseHistDate('1938-02-30')).toBeNull();
    expect(parseHistDate('1900-02-29')).toBeNull();
    expect(parseHistDate('2000-02-29')).not.toBeNull();
    expect(parseHistDate('1950-10-25T24:00')).toBeNull();
  });

  it('formats in both languages', () => {
    const t = histDateToSeconds('1949-04-21T06:00');
    expect(formatSeconds(t, 'zh')).toBe('1949年4月21日');
    expect(formatSeconds(t, 'en', 'hour')).toBe('21 Apr 1949, 06:00');
    expect(formatSeconds(histDateToSeconds('-216-08-02'), 'zh')).toBe('前216年8月2日');
    expect(formatSeconds(histDateToSeconds('-216-08-02'), 'en')).toBe('2 Aug 216 BCE');
  });

  it('serialises seconds back to the data format', () => {
    for (const d of ['1938-04-07', '1949-04-21T06:30', '-216-08-02']) expect(secondsToHistDate(histDateToSeconds(d))).toBe(d);
  });
});
