import {
  BoundingSphere,
  CallbackPositionProperty,
  CallbackProperty,
  Cartesian2,
  Cartesian3,
  Color,
  ColorMaterialProperty,
  ConstantProperty,
  DistanceDisplayCondition,
  EllipsoidTerrainProvider,
  Entity,
  HeightReference,
  HorizontalOrigin,
  ImageryLayer,
  Ion,
  LabelStyle,
  Math as CesiumMath,
  NearFarScalar,
  OpenStreetMapImageryProvider,
  PolygonHierarchy,
  Terrain,
  TileMapServiceImageryProvider,
  VerticalOrigin,
  Viewer,
  buildModuleUrl,
} from 'cesium';
import {
  movementArrowAt,
  movementPathAt,
  tr,
  zoneRingAt,
  type BattleRenderer,
  type Camera,
  type I18nText,
  type Lang,
  type LonLat,
  type Scene,
  type Side,
} from '@tgw/core';

export interface CesiumRendererOptions {
  /** Cesium ion token. When set, ion world terrain is used; otherwise the globe is a smooth ellipsoid. */
  ionToken?: string;
  /** Base imagery. `naturalEarth` is bundled with Cesium and public domain; `osm` uses OpenStreetMap tiles. */
  imagery?: 'naturalEarth' | 'osm';
}

const PLACE_STYLE: Record<number, { font: string; pixelSize: number; far: number }> = {
  1: { font: '600 16px "Noto Sans SC", "PingFang SC", sans-serif', pixelSize: 9, far: 3.0e6 },
  2: { font: '500 14px "Noto Sans SC", "PingFang SC", sans-serif', pixelSize: 7, far: 1.2e6 },
  3: { font: '400 12px "Noto Sans SC", "PingFang SC", sans-serif', pixelSize: 5, far: 4.0e5 },
};

const toCartesians = (ring: LonLat[]) => ring.map(([lon, lat]) => Cartesian3.fromDegrees(lon, lat));

export class CesiumRenderer implements BattleRenderer {
  private viewer?: Viewer;
  private scene?: Scene;
  private t = 0;
  private lang: Lang = 'zh';
  private entities: Entity[] = [];
  private labelTexts: { entity: Entity; text: I18nText }[] = [];
  private renderUntil = 0;

  constructor(private readonly options: CesiumRendererOptions = {}) {}

  async mount(container: HTMLElement): Promise<void> {
    const { ionToken, imagery = 'naturalEarth' } = this.options;
    if (ionToken) Ion.defaultAccessToken = ionToken;
    const baseLayer =
      imagery === 'osm'
        ? new ImageryLayer(new OpenStreetMapImageryProvider({ url: 'https://tile.openstreetmap.org/' }))
        : ImageryLayer.fromProviderAsync(TileMapServiceImageryProvider.fromUrl(buildModuleUrl('Assets/Textures/NaturalEarthII')));

    this.viewer = new Viewer(container, {
      baseLayer,
      terrain: ionToken ? Terrain.fromWorldTerrain() : undefined,
      terrainProvider: ionToken ? undefined : new EllipsoidTerrainProvider(),
      animation: false,
      timeline: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      requestRenderMode: true,
      maximumRenderTimeChange: Infinity,
    });
    const { scene } = this.viewer;
    scene.globe.enableLighting = false;
    scene.globe.depthTestAgainstTerrain = false;
    scene.fog.enabled = true;
    if (scene.skyAtmosphere) scene.skyAtmosphere.show = true;
    scene.screenSpaceCameraController.minimumZoomDistance = 2_000;
    // Render-on-demand saves power, but ground polygons are built asynchronously; keep
    // rendering briefly after each change so they appear without further interaction.
    const viewer = this.viewer;
    scene.postRender.addEventListener(() => {
      const pending = !viewer.dataSourceDisplay.ready || !scene.globe.tilesLoaded;
      if (pending || performance.now() < this.renderUntil) scene.requestRender();
    });
  }

  private refresh(ms = 1500) {
    this.renderUntil = Math.max(this.renderUntil, performance.now() + ms);
    this.viewer?.scene.requestRender();
  }

  load(scene: Scene): void {
    const viewer = this.requireViewer();
    this.clear();
    this.scene = scene;
    this.t = scene.range.start;
    const sides = new Map(scene.sides.map((s) => [s.id, s]));

    for (const zone of scene.zones) {
      const color = this.sideColor(sides.get(zone.side));
      this.add({
        id: `zone:${zone.id}`,
        polygon: {
          hierarchy: new CallbackProperty(() => {
            const ring = zoneRingAt(zone, this.t);
            return ring ? new PolygonHierarchy(toCartesians(ring)) : undefined;
          }, false),
          material: new ColorMaterialProperty(color.withAlpha(0.42)),
        },
        polyline: {
          positions: new CallbackProperty(() => {
            const ring = zoneRingAt(zone, this.t);
            return ring ? toCartesians([...ring, ring[0]!]) : [];
          }, false),
          width: 2,
          material: color.withAlpha(0.9),
          clampToGround: true,
        },
      });
    }

    for (const m of scene.movements) {
      const side = sides.get(m.side);
      const color = this.sideColor(side);
      const alpha = new CallbackProperty(() => (this.t > m.end ? 0.45 : 0.82), false);
      this.add({
        id: `move:${m.id}`,
        polygon: {
          hierarchy: new CallbackProperty(() => {
            const ring = movementArrowAt(m, this.t);
            return ring ? new PolygonHierarchy(toCartesians(ring)) : undefined;
          }, false),
          material: new ColorMaterialProperty(new CallbackProperty(() => color.withAlpha(alpha.getValue() as number), false)),
        },
      });
      const label = this.add({
        id: `move-label:${m.id}`,
        position: new CallbackPositionProperty(() => {
          const path = movementPathAt(m, this.t);
          const head = path?.[path.length - 1];
          return head ? Cartesian3.fromDegrees(head[0], head[1]) : undefined;
        }, false),
        label: {
          text: '',
          font: '600 13px "Noto Sans SC", "PingFang SC", sans-serif',
          fillColor: Color.WHITE,
          outlineColor: color.darken(0.4, new Color()),
          outlineWidth: 4,
          style: LabelStyle.FILL_AND_OUTLINE,
          pixelOffset: new Cartesian2(10, -10),
          horizontalOrigin: HorizontalOrigin.LEFT,
          heightReference: HeightReference.CLAMP_TO_GROUND,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          show: new CallbackProperty(() => this.t >= m.start && this.t <= m.end, false),
        },
      });
      this.labelTexts.push({ entity: label, text: m.label });
    }

    for (const p of scene.places) {
      const style = PLACE_STYLE[p.rank] ?? PLACE_STYLE[2]!;
      const isFeature = p.kind === 'river' || p.kind === 'mountain';
      const entity = this.add({
        id: `place:${p.id}`,
        position: Cartesian3.fromDegrees(p.coord[0], p.coord[1]),
        point: {
          show: !isFeature,
          pixelSize: style.pixelSize,
          color: p.kind === 'hq' ? Color.fromCssColorString('#f5c542') : Color.fromCssColorString('#f4efe3'),
          outlineColor: Color.fromCssColorString('#2b2b2b'),
          outlineWidth: 1.5,
          heightReference: HeightReference.CLAMP_TO_GROUND,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          distanceDisplayCondition: new DistanceDisplayCondition(0, style.far),
        },
        label: {
          text: '',
          font: isFeature ? style.font.replace(/^\d+ /, 'italic 500 ') : style.font,
          fillColor: Color.fromCssColorString(p.kind === 'river' ? '#cfe6ff' : '#fdf8ec'),
          outlineColor: Color.fromCssColorString('#1b1b1b'),
          outlineWidth: 3,
          style: LabelStyle.FILL_AND_OUTLINE,
          verticalOrigin: isFeature ? VerticalOrigin.CENTER : VerticalOrigin.BOTTOM,
          pixelOffset: new Cartesian2(0, isFeature ? 0 : -10),
          heightReference: HeightReference.CLAMP_TO_GROUND,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
          distanceDisplayCondition: new DistanceDisplayCondition(0, style.far),
          scaleByDistance: new NearFarScalar(2e4, 1.1, style.far, 0.8),
        },
      });
      this.labelTexts.push({ entity, text: p.name });
    }

    this.applyLang();
    this.flyTo(scene.camera, 0);
    this.refresh(3000);
  }

  setTime(t: number): void {
    this.t = t;
    this.refresh();
  }

  setLang(lang: Lang): void {
    this.lang = lang;
    this.applyLang();
  }

  flyTo(camera: Camera, durationSec = 2): void {
    const viewer = this.requireViewer();
    viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(camera.lon, camera.lat, camera.height),
      orientation: {
        heading: CesiumMath.toRadians(camera.heading ?? 0),
        pitch: CesiumMath.toRadians(camera.pitch ?? -50),
        roll: 0,
      },
      duration: durationSec,
      complete: () => this.refresh(),
    });
  }

  /** Bounding sphere of everything in the current scene, useful for "fit all". */
  sceneBounds(): BoundingSphere | undefined {
    if (!this.scene) return undefined;
    const pts = [
      ...this.scene.places.map((p) => Cartesian3.fromDegrees(p.coord[0], p.coord[1])),
      ...this.scene.movements.flatMap((m) => m.path.map((p) => Cartesian3.fromDegrees(p.lon, p.lat))),
    ];
    return pts.length ? BoundingSphere.fromPoints(pts) : undefined;
  }

  destroy(): void {
    this.clear();
    this.viewer?.destroy();
    this.viewer = undefined;
  }

  private applyLang() {
    for (const { entity, text } of this.labelTexts) {
      if (entity.label) entity.label.text = new ConstantProperty(tr(text, this.lang));
    }
    this.refresh(300);
  }

  private sideColor(side: Side | undefined): Color {
    return side ? Color.fromCssColorString(side.color) : Color.GRAY;
  }

  private add(options: Entity.ConstructorOptions): Entity {
    const entity = this.requireViewer().entities.add(options);
    this.entities.push(entity);
    return entity;
  }

  private clear() {
    const viewer = this.viewer;
    if (viewer) for (const e of this.entities) viewer.entities.remove(e);
    this.entities = [];
    this.labelTexts = [];
  }

  private requireViewer(): Viewer {
    if (!this.viewer) throw new Error('CesiumRenderer.mount() must be called first');
    return this.viewer;
  }
}
