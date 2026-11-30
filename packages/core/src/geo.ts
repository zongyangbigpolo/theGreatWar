export type LonLat = [number, number];
type XY = [number, number];

const KM_PER_DEG_LAT = 110.574;
const KM_PER_DEG_LON_EQ = 111.32;

/** Local equirectangular projection in kilometres; accurate enough for battlefield-scale shapes. */
export function makeLocalProjection(origin: LonLat) {
  const k = Math.cos((origin[1] * Math.PI) / 180) * KM_PER_DEG_LON_EQ;
  return {
    toXY: ([lon, lat]: LonLat): XY => [(lon - origin[0]) * k, (lat - origin[1]) * KM_PER_DEG_LAT],
    toLonLat: ([x, y]: XY): LonLat => [origin[0] + x / k, origin[1] + y / KM_PER_DEG_LAT],
  };
}

export function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * f;
}

export function lerpLonLat(a: LonLat, b: LonLat, f: number): LonLat {
  return [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
}

const dist = (a: XY, b: XY) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Uniform Catmull-Rom smoothing; endpoints are kept. */
export function smooth(points: XY[], segments = 8): XY[] {
  if (points.length < 3) return points.slice();
  const out: XY[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(i - 1, 0)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(i + 2, points.length - 1)]!;
    for (let s = 0; s < segments; s++) {
      const t = s / segments;
      const t2 = t * t;
      const t3 = t2 * t;
      const c = (a: number, b: number, cc: number, d: number) =>
        0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
      out.push([c(p0[0], p1[0], p2[0], p3[0]), c(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(points[points.length - 1]!);
  return out;
}

function dedupe(points: XY[], eps = 1e-6): XY[] {
  const out: XY[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || dist(last, p) > eps) out.push(p);
  }
  return out;
}

function cutAt(points: XY[], length: number): { body: XY[]; rest: XY[] } {
  let acc = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const d = dist(a, b);
    if (acc + d >= length) {
      const f = d === 0 ? 0 : (length - acc) / d;
      const m: XY = [lerp(a[0], b[0], f), lerp(a[1], b[1], f)];
      return { body: [...points.slice(0, i + 1), m], rest: [m, ...points.slice(i + 1)] };
    }
    acc += d;
  }
  return { body: points.slice(), rest: [points[points.length - 1]!] };
}

function polylineLength(points: XY[]): number {
  let l = 0;
  for (let i = 0; i < points.length - 1; i++) l += dist(points[i]!, points[i + 1]!);
  return l;
}

function normalAt(points: XY[], i: number): XY {
  const prev = points[Math.max(i - 1, 0)]!;
  const next = points[Math.min(i + 1, points.length - 1)]!;
  const dx = next[0] - prev[0];
  const dy = next[1] - prev[1];
  const len = Math.hypot(dx, dy) || 1;
  return [-dy / len, dx / len];
}

/**
 * Builds a tapered "military" arrow polygon along a path.
 * Returns a closed ring (first point not repeated) in lon/lat, or null if the path is degenerate.
 */
export function fatArrow(path: LonLat[], widthKm: number): LonLat[] | null {
  if (path.length < 2) return null;
  const proj = makeLocalProjection(path[0]!);
  const pts = dedupe(smooth(dedupe(path.map(proj.toXY))));
  const total = polylineLength(pts);
  if (pts.length < 2 || total < widthKm * 0.3) return null;

  const headLen = Math.min(widthKm * 2.2, total * 0.5);
  const headHalf = widthKm * 1.05;
  const { body, rest } = cutAt(pts, total - headLen);
  const bodyLen = polylineLength(body);
  const tip = rest[rest.length - 1]!;
  const neck = body[body.length - 1]!;

  const left: XY[] = [];
  const right: XY[] = [];
  let acc = 0;
  for (let i = 0; i < body.length; i++) {
    if (i > 0) acc += dist(body[i - 1]!, body[i]!);
    const half = (widthKm / 2) * (0.55 + 0.45 * (bodyLen > 0 ? acc / bodyLen : 1));
    const n = normalAt(body, i);
    left.push([body[i]![0] + n[0] * half, body[i]![1] + n[1] * half]);
    right.push([body[i]![0] - n[0] * half, body[i]![1] - n[1] * half]);
  }
  const hx = tip[0] - neck[0];
  const hy = tip[1] - neck[1];
  const hl = Math.hypot(hx, hy) || 1;
  const hn: XY = [-hy / hl, hx / hl];
  const wingL: XY = [neck[0] + hn[0] * headHalf, neck[1] + hn[1] * headHalf];
  const wingR: XY = [neck[0] - hn[0] * headHalf, neck[1] - hn[1] * headHalf];

  const ring: XY[] = [...left, wingL, tip, wingR, ...right.reverse()];
  return ring.map(proj.toLonLat);
}

/** Point at the middle (by length) of a lon/lat polyline. */
export function midpoint(path: LonLat[]): LonLat | null {
  if (path.length === 0) return null;
  if (path.length === 1) return path[0]!;
  const proj = makeLocalProjection(path[0]!);
  const pts = path.map(proj.toXY);
  const { rest } = cutAt(pts, polylineLength(pts) / 2);
  return proj.toLonLat(rest[0]!);
}
