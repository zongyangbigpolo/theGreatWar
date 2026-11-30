import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BASE = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson';
/** Lon/lat window covering the battles in this repository; widen it when adding battles elsewhere. */
export const HYDRO_BBOX = [95, 15, 145, 52] as const;

type Pos = [number, number];
interface Feature {
  properties: Record<string, unknown>;
  geometry: { type: string; coordinates: unknown };
}

export interface Hydro {
  rivers: { rank: number; lines: Pos[][] }[];
  lakes: { rank: number; rings: Pos[][] }[];
}

const inBox = ([lon, lat]: Pos) => lon >= HYDRO_BBOX[0] && lon <= HYDRO_BBOX[2] && lat >= HYDRO_BBOX[1] && lat <= HYDRO_BBOX[3];
const round = (p: Pos): Pos => [Math.round(p[0] * 1000) / 1000, Math.round(p[1] * 1000) / 1000];

function thin(line: Pos[], minDeg: number): Pos[] {
  const out: Pos[] = [];
  for (const p of line) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= minDeg) out.push(round(p));
  }
  const end = line[line.length - 1];
  if (end && out.length && out[out.length - 1] !== end) out[out.length - 1] = round(end);
  return out;
}

const lines = (g: Feature['geometry']): Pos[][] =>
  g.type === 'LineString' ? [g.coordinates as Pos[]] : g.type === 'MultiLineString' ? (g.coordinates as Pos[][]) : [];
const rings = (g: Feature['geometry']): Pos[][] =>
  g.type === 'Polygon' ? [(g.coordinates as Pos[][])[0]!] : g.type === 'MultiPolygon' ? (g.coordinates as Pos[][][]).map((p) => p[0]!) : [];

async function features(name: string): Promise<Feature[]> {
  const res = await fetch(`${BASE}/${name}.geojson`);
  if (!res.ok) throw new Error(`${res.status} ${name}`);
  return ((await res.json()) as { features: Feature[] }).features;
}

export async function buildHydro(outDir: string): Promise<string> {
  const hydro: Hydro = { rivers: [], lakes: [] };
  for (const f of await features('ne_10m_rivers_lake_centerlines')) {
    const rank = Number(f.properties.scalerank ?? 10);
    const kept = lines(f.geometry)
      .filter((l) => l.some(inBox))
      .map((l) => thin(l, 0.01))
      .filter((l) => l.length > 1);
    if (kept.length) hydro.rivers.push({ rank, lines: kept });
  }
  for (const f of await features('ne_10m_lakes')) {
    const rank = Number(f.properties.scalerank ?? 10);
    const kept = rings(f.geometry)
      .filter((r) => r.some(inBox))
      .map((r) => thin(r, 0.01))
      .filter((r) => r.length > 3);
    if (kept.length) hydro.lakes.push({ rank, rings: kept });
  }
  mkdirSync(outDir, { recursive: true });
  const file = join(outDir, 'hydro.json');
  writeFileSync(file, JSON.stringify(hydro));
  return file;
}
