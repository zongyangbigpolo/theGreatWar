import { describe, expect, it } from 'vitest';
import { BattleSchema, checkContent } from '../src';

const t = (zh: string) => ({ zh, en: zh });

const battle = BattleSchema.parse({
  id: 'demo',
  name: t('演示'),
  summary: t('演示'),
  location: t('某地'),
  period: { start: '1938-03-23', end: '1938-04-07' },
  camera: { lon: 117.7, lat: 34.5, height: 100000 },
  sides: [
    { id: 'a', name: t('甲'), color: '#aa0000' },
    { id: 'b', name: t('乙'), color: '#0000aa' },
  ],
  result: t('甲胜'),
  movements: [
    { id: 'm1', side: 'c', label: t('进攻'), path: [[117, 34, '1938-03-25'], [117.1, 34.1, '1938-03-24']] },
  ],
  phases: [{ at: '1938-05-01', title: t('后'), text: t('后') }],
  sources: [{ ref: 'missing' }],
});

describe('checkContent', () => {
  it('reports cross-reference and chronology errors', () => {
    const messages = checkContent({ wars: [], battles: [battle], sources: [] }).map((i) => i.message);
    expect(messages).toContain('unknown side "c"');
    expect(messages).toContain('waypoint 1938-03-24 is earlier than the previous one');
    expect(messages).toContain('1938-05-01 is outside the battle period');
    expect(messages).toContain('unknown source "missing"');
  });

  it('rejects unknown fields and missing translations at the schema level', () => {
    expect(BattleSchema.safeParse({ ...battle, extra: 1 }).success).toBe(false);
    expect(BattleSchema.safeParse({ ...battle, name: { zh: '演示' } }).success).toBe(false);
  });
});
