import type { Battle, Camera, Commander, Force, MovementKind, Place, Side, Source, War } from './schema';
import type { I18nText } from './text';
import { histDateToSeconds, type TimePrecision } from './time';
import { fatArrow, lerp, lerpLonLat, midpoint, type LonLat } from './geo';

export interface TimedPoint {
  lon: number;
  lat: number;
  t: number;
}

export interface SceneMovement {
  id: string;
  side: string;
  kind: MovementKind;
  label: I18nText;
  path: TimedPoint[];
  start: number;
  end: number;
  widthKm: number;
}

export interface SceneZone {
  id: string;
  side: string;
  label?: I18nText;
  keyframes: { t: number; ring: LonLat[] }[];
  until?: number;
}

export interface ScenePhase {
  t: number;
  title: I18nText;
  text: I18nText;
  camera?: Camera;
  sources: ResolvedSourceRef[];
}

export interface ResolvedSourceRef {
  ref: string;
  loc?: string | I18nText;
  source: Source;
}

export interface Scene {
  id: string;
  war?: string;
  name: I18nText;
  summary: I18nText;
  location: I18nText;
  result: I18nText;
  note?: I18nText;
  range: { start: number; end: number };
  precision: TimePrecision;
  camera: Camera;
  sides: Side[];
  commanders: Commander[];
  forces: Force[];
  casualties: { side: string; text: I18nText }[];
  places: Place[];
  movements: SceneMovement[];
  zones: SceneZone[];
  phases: ScenePhase[];
  sources: ResolvedSourceRef[];
}

export interface CatalogEntry {
  id: string;
  name: I18nText;
  location: I18nText;
  range: { start: number; end: number };
  camera: Camera;
}

export interface CatalogWar {
  id: string;
  name: I18nText;
  summary: I18nText;
  range: { start: number; end: number };
  battles: string[];
}

export interface Catalog {
  wars: CatalogWar[];
  battles: CatalogEntry[];
}

const DEFAULT_WIDTH: Record<MovementKind, number> = {
  attack: 1,
  advance: 0.8,
  encircle: 0.8,
  reinforce: 0.6,
  retreat: 0.6,
};

function resolveRefs(refs: { ref: string; loc?: string | I18nText }[] | undefined, sources: Map<string, Source>): ResolvedSourceRef[] {
  return (refs ?? []).map((r) => {
    const source = sources.get(r.ref);
    if (!source) throw new Error(`Unknown source "${r.ref}"`);
    return { ...r, source };
  });
}

/** Default arrow width grows with the square root of the battle's overview altitude (140 km → ~4 km, 700 km → ~9 km). */
function baseWidthKm(camera: Camera): number {
  return Math.max(0.3, 0.35 * Math.sqrt(camera.height / 1000));
}

export function compileBattle(battle: Battle, sources: Source[]): Scene {
  const sourceMap = new Map(sources.map((s) => [s.id, s]));
  const base = baseWidthKm(battle.camera);
  return {
    id: battle.id,
    war: battle.war,
    name: battle.name,
    summary: battle.summary,
    location: battle.location,
    result: battle.result,
    note: battle.note,
    range: { start: histDateToSeconds(battle.period.start), end: histDateToSeconds(battle.period.end) },
    precision: battle.precision,
    camera: battle.camera,
    sides: battle.sides,
    commanders: battle.commanders,
    forces: battle.forces,
    casualties: battle.casualties,
    places: battle.places,
    movements: battle.movements.map((m) => {
      const path = m.path.map(([lon, lat, at]) => ({ lon, lat, t: histDateToSeconds(at) }));
      return {
        id: m.id,
        side: m.side,
        kind: m.kind,
        label: m.label,
        path,
        start: path[0]!.t,
        end: path[path.length - 1]!.t,
        widthKm: m.widthKm ?? base * DEFAULT_WIDTH[m.kind],
      };
    }),
    zones: battle.zones.map((z) => ({
      id: z.id,
      side: z.side,
      label: z.label,
      keyframes: z.keyframes.map((k) => ({ t: histDateToSeconds(k.at), ring: k.polygon as LonLat[] })),
      until: z.until ? histDateToSeconds(z.until) : undefined,
    })),
    phases: battle.phases.map((p) => ({
      t: histDateToSeconds(p.at),
      title: p.title,
      text: p.text,
      camera: p.camera,
      sources: resolveRefs(p.sources, sourceMap),
    })),
    sources: resolveRefs(battle.sources, sourceMap),
  };
}

export function compileCatalog(wars: War[], battles: Battle[]): Catalog {
  return {
    wars: wars
      .map((w) => ({
        id: w.id,
        name: w.name,
        summary: w.summary,
        range: { start: histDateToSeconds(w.period.start), end: histDateToSeconds(w.period.end) },
        battles: w.battles,
      }))
      .sort((a, b) => a.range.start - b.range.start),
    battles: battles
      .map((b) => ({
        id: b.id,
        name: b.name,
        location: b.location,
        range: { start: histDateToSeconds(b.period.start), end: histDateToSeconds(b.period.end) },
        camera: b.camera,
      }))
      .sort((a, b) => a.range.start - b.range.start),
  };
}

/** Portion of a movement's path travelled by time t, or null if it has not started. */
export function movementPathAt(m: SceneMovement, t: number): LonLat[] | null {
  if (t < m.start) return null;
  const out: LonLat[] = [[m.path[0]!.lon, m.path[0]!.lat]];
  for (let i = 1; i < m.path.length; i++) {
    const a = m.path[i - 1]!;
    const b = m.path[i]!;
    if (t >= b.t) {
      out.push([b.lon, b.lat]);
      continue;
    }
    const f = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t);
    out.push(lerpLonLat([a.lon, a.lat], [b.lon, b.lat], f));
    break;
  }
  return out;
}

export function movementArrowAt(m: SceneMovement, t: number): LonLat[] | null {
  const path = movementPathAt(m, t);
  return path ? fatArrow(path, m.widthKm) : null;
}

export function movementLabelAnchor(m: SceneMovement): LonLat | null {
  return midpoint(m.path.map((p) => [p.lon, p.lat] as LonLat));
}

/** Zone outline at time t: linear between keyframes with equal vertex counts, stepped otherwise. */
export function zoneRingAt(z: SceneZone, t: number): LonLat[] | null {
  const kfs = z.keyframes;
  if (kfs.length === 0 || t < kfs[0]!.t) return null;
  if (z.until !== undefined && t >= z.until) return null;
  for (let i = kfs.length - 1; i >= 0; i--) {
    const a = kfs[i]!;
    if (t < a.t) continue;
    const b = kfs[i + 1];
    if (!b || b.ring.length !== a.ring.length || b.t === a.t) return a.ring;
    const f = (t - a.t) / (b.t - a.t);
    return a.ring.map((p, j) => [lerp(p[0], b.ring[j]![0], f), lerp(p[1], b.ring[j]![1], f)] as LonLat);
  }
  return null;
}

export function activePhaseIndex(scene: Pick<Scene, 'phases'>, t: number): number {
  let idx = -1;
  scene.phases.forEach((p, i) => {
    if (p.t <= t) idx = i;
  });
  return idx;
}
