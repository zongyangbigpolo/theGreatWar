import {
  CallbackPositionProperty,
  CallbackProperty,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Color,
  ConstantProperty,
  HeadingPitchRoll,
  LabelStyle,
  Math as CesiumMath,
  Transforms,
  VerticalOrigin,
  type Entity,
  type Viewer,
} from 'cesium';
import { movementPathAt, tr, zoneRingAt, type Camera, type I18nText, type Lang, type LonLat, type Scene } from '@tgw/core';

const KM_PER_DEG = 111.32;

function bearing(a: LonLat, b: LonLat): number {
  const dx = (b[0] - a[0]) * Math.cos(CesiumMath.toRadians((a[1] + b[1]) / 2));
  const dy = b[1] - a[1];
  return Math.atan2(dx, dy);
}

function ringSizeKm(ring: LonLat[]): number {
  const lons = ring.map((p) => p[0]);
  const lats = ring.map((p) => p[1]);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const w = (Math.max(...lons) - Math.min(...lons)) * KM_PER_DEG * Math.cos(CesiumMath.toRadians(midLat));
  const h = (Math.max(...lats) - Math.min(...lats)) * KM_PER_DEG;
  return Math.hypot(w, h);
}

function centroid(ring: LonLat[]): LonLat {
  const n = ring.length;
  return [ring.reduce((s, p) => s + p[0], 0) / n, ring.reduce((s, p) => s + p[1], 0) / n];
}

interface PieceSpec {
  id: string;
  side: string;
  label: I18nText;
  radius: number;
  /** Position and facing at time t, or null when the piece is off the board. */
  at: (t: number) => { pos: LonLat; heading: number } | null;
}

/**
 * Board-game style unit pieces: a side-coloured base with a standing banner and the unit name,
 * moving along each movement and holding each small controlled area (garrisons, perimeters).
 */
export class Pieces {
  private entities: Entity[] = [];
  private labels: { entity: Entity; text: I18nText }[] = [];
  visible = false;

  constructor(
    private readonly viewer: Viewer,
    private readonly time: () => number,
  ) {}

  load(scene: Scene) {
    this.clear();
    const span = Math.max(1, scene.range.end - scene.range.start);
    // Pieces must read as game tokens from the battle's overview distance: ~1.6% of its altitude.
    const token = Math.max(40, scene.camera.height * 0.011);
    const linger = span * 0.06;
    const colors = new Map(scene.sides.map((s) => [s.id, Color.fromCssColorString(s.color)]));
    const specs: PieceSpec[] = [];

    for (const m of scene.movements) {
      specs.push({
        id: `move:${m.id}`,
        side: m.side,
        label: m.label,
        radius: token,
        at: (t) => {
          if (t < m.start || t > m.end + linger) return null;
          const path = movementPathAt(m, Math.min(t, m.end));
          if (!path) return null;
          const head = path[path.length - 1]!;
          const prev = path.length > 1 ? path[path.length - 2]! : [m.path[1]!.lon, m.path[1]!.lat] as LonLat;
          return { pos: head, heading: path.length > 1 ? bearing(prev, head) : bearing(head, prev) };
        },
      });
    }

    for (const z of scene.zones) {
      const first = z.keyframes[0]?.ring;
      if (!first || !z.label) continue;
      const size = ringSizeKm(first);
      if (size * 1000 > scene.camera.height * 0.25) continue;
      specs.push({
        id: `zone:${z.id}`,
        side: z.side,
        label: z.label,
        radius: token * 0.85,
        at: (t) => {
          const ring = zoneRingAt(z, t);
          return ring ? { pos: centroid(ring), heading: 0 } : null;
        },
      });
    }

    for (const spec of specs) this.addPiece(spec, colors.get(spec.side) ?? Color.GRAY);
  }

  private addPiece(spec: PieceSpec, color: Color) {
    const r = spec.radius;
    const baseH = r * 0.45;
    const flagH = r * 2.2;
    const show = new CallbackProperty(() => this.visible && spec.at(this.time()) !== null, false);
    const position = (lift: number) =>
      new CallbackPositionProperty(() => {
        const s = spec.at(this.time());
        return s ? Cartesian3.fromDegrees(s.pos[0], s.pos[1], this.groundAt(s.pos) + lift) : undefined;
      }, false);
    const orientation = new CallbackProperty(() => {
      const s = spec.at(this.time());
      if (!s) return undefined;
      return Transforms.headingPitchRollQuaternion(Cartesian3.fromDegrees(s.pos[0], s.pos[1]), new HeadingPitchRoll(s.heading, 0, 0));
    }, false);
    const dark = color.darken(0.45, new Color());

    this.add({
      id: `piece-base:${spec.id}`,
      position: position(baseH / 2),
      cylinder: {
        show,
        length: baseH,
        topRadius: r * 0.82,
        bottomRadius: r,
        material: color,
        outline: true,
        outlineColor: dark,
      },
    });
    this.add({
      id: `piece-pole:${spec.id}`,
      position: position(baseH + flagH / 2),
      orientation: orientation as never,
      box: {
        show,
        dimensions: new Cartesian3(r * 0.09, r * 0.09, flagH),
        material: dark,
      },
    });
    const banner = this.add({
      id: `piece-flag:${spec.id}`,
      position: position(baseH + flagH * 0.72),
      orientation: orientation as never,
      box: {
        show,
        dimensions: new Cartesian3(r * 0.07, r * 1.5, flagH * 0.38),
        material: color.brighten(0.25, new Color()),
        outline: true,
        outlineColor: dark,
      },
      label: {
        show,
        text: '',
        font: '600 13px "Noto Sans SC", "PingFang SC", sans-serif',
        fillColor: Color.WHITE,
        outlineColor: dark,
        outlineWidth: 4,
        style: LabelStyle.FILL_AND_OUTLINE,
        verticalOrigin: VerticalOrigin.BOTTOM,
        pixelOffset: new Cartesian2(0, -14),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
    this.labels.push({ entity: banner, text: spec.label });
  }

  /** Ground height as drawn (globe heights already include exaggeration); 0 until the tile has loaded. */
  private groundAt(pos: LonLat): number {
    const scene = this.viewer.scene;
    const h = scene.globe.getHeight(Cartographic.fromDegrees(pos[0], pos[1]));
    return h === undefined ? 0 : Math.max(0, h);
  }

  setLang(lang: Lang) {
    for (const { entity, text } of this.labels) if (entity.label) entity.label.text = new ConstantProperty(tr(text, lang));
  }

  private add(options: Entity.ConstructorOptions): Entity {
    const e = this.viewer.entities.add(options);
    this.entities.push(e);
    return e;
  }

  clear() {
    for (const e of this.entities) this.viewer.entities.remove(e);
    this.entities = [];
    this.labels = [];
  }
}

/** Re-poses a top-down camera as a low oblique view of the same target, keeping roughly the same distance. */
export function obliqueCamera(cam: Camera, pitchDeg = -32): Camera {
  const pitch = Math.abs(cam.pitch ?? -50);
  if (pitch <= Math.abs(pitchDeg) + 3) return cam;
  const heading = CesiumMath.toRadians(cam.heading ?? 0);
  const toTarget = cam.height / Math.tan(CesiumMath.toRadians(pitch));
  const kmLon = KM_PER_DEG * 1000 * Math.cos(CesiumMath.toRadians(cam.lat));
  const target: LonLat = [
    cam.lon + (toTarget * Math.sin(heading)) / kmLon,
    cam.lat + (toTarget * Math.cos(heading)) / (KM_PER_DEG * 1000),
  ];
  const slant = (cam.height / Math.sin(CesiumMath.toRadians(pitch))) * 0.85;
  const p = CesiumMath.toRadians(Math.abs(pitchDeg));
  const back = slant * Math.cos(p);
  return {
    lon: target[0] - (back * Math.sin(heading)) / kmLon,
    lat: target[1] - (back * Math.cos(heading)) / (KM_PER_DEG * 1000),
    height: slant * Math.sin(p),
    heading: cam.heading ?? 0,
    pitch: pitchDeg,
  };
}
