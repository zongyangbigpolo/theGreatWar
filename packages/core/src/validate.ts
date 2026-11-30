import type { Battle, Source, War } from './schema';
import { histDateToSeconds } from './time';

export interface Issue {
  where: string;
  message: string;
}

/** Cross-reference and chronology checks that a schema alone cannot express. */
export function checkContent(input: { wars: War[]; battles: Battle[]; sources: Source[] }): Issue[] {
  const issues: Issue[] = [];
  const add = (where: string, message: string) => issues.push({ where, message });

  const dupes = (ids: string[], where: string) => {
    const seen = new Set<string>();
    for (const id of ids) {
      if (seen.has(id)) add(where, `duplicate id "${id}"`);
      seen.add(id);
    }
  };

  dupes(input.sources.map((s) => s.id), 'sources');
  dupes(input.wars.map((w) => w.id), 'wars');
  dupes(input.battles.map((b) => b.id), 'battles');

  const sourceIds = new Set(input.sources.map((s) => s.id));
  const battleIds = new Set(input.battles.map((b) => b.id));
  const warIds = new Set(input.wars.map((w) => w.id));

  for (const w of input.wars) {
    const at = `war ${w.id}`;
    if (histDateToSeconds(w.period.end) < histDateToSeconds(w.period.start)) add(at, 'period ends before it starts');
    for (const b of w.battles) if (!battleIds.has(b)) add(at, `unknown battle "${b}"`);
  }

  for (const b of input.battles) {
    const at = `battle ${b.id}`;
    const start = histDateToSeconds(b.period.start);
    const end = histDateToSeconds(b.period.end);
    if (end < start) add(at, 'period ends before it starts');
    const inRange = (date: string, where: string) => {
      const t = histDateToSeconds(date);
      if (t < start || t > end) add(`${at} ${where}`, `${date} is outside the battle period`);
      return t;
    };

    if (b.war) {
      if (!warIds.has(b.war)) add(at, `unknown war "${b.war}"`);
      else if (!input.wars.find((w) => w.id === b.war)!.battles.includes(b.id)) add(at, `war "${b.war}" does not list this battle`);
    }

    const sideIds = new Set(b.sides.map((s) => s.id));
    dupes(b.sides.map((s) => s.id), `${at} sides`);
    dupes(b.places.map((p) => p.id), `${at} places`);
    dupes(b.movements.map((m) => m.id), `${at} movements`);
    dupes(b.zones.map((z) => z.id), `${at} zones`);

    const sideRef = (side: string, where: string) => {
      if (!sideIds.has(side)) add(`${at} ${where}`, `unknown side "${side}"`);
    };
    b.commanders.forEach((c, i) => sideRef(c.side, `commanders[${i}]`));
    b.forces.forEach((f, i) => sideRef(f.side, `forces[${i}]`));
    b.casualties.forEach((c, i) => sideRef(c.side, `casualties[${i}]`));

    for (const m of b.movements) {
      sideRef(m.side, `movement ${m.id}`);
      let prev = -Infinity;
      for (const [, , date] of m.path) {
        const t = inRange(date, `movement ${m.id}`);
        if (t < prev) add(`${at} movement ${m.id}`, `waypoint ${date} is earlier than the previous one`);
        prev = t;
      }
    }

    for (const z of b.zones) {
      sideRef(z.side, `zone ${z.id}`);
      let prev = -Infinity;
      for (const k of z.keyframes) {
        const t = inRange(k.at, `zone ${z.id}`);
        if (t <= prev) add(`${at} zone ${z.id}`, `keyframe ${k.at} is not after the previous one`);
        prev = t;
      }
      if (z.until) inRange(z.until, `zone ${z.id}`);
    }

    let prevPhase = -Infinity;
    b.phases.forEach((p, i) => {
      const t = inRange(p.at, `phases[${i}]`);
      if (t < prevPhase) add(`${at} phases[${i}]`, `phase ${p.at} is earlier than the previous one`);
      prevPhase = t;
      for (const r of p.sources ?? []) if (!sourceIds.has(r.ref)) add(`${at} phases[${i}]`, `unknown source "${r.ref}"`);
    });

    for (const r of b.sources) if (!sourceIds.has(r.ref)) add(`${at} sources`, `unknown source "${r.ref}"`);
  }

  return issues;
}
