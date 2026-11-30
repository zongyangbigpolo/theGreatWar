import {
  Credit,
  CustomHeightmapTerrainProvider,
  GeographicTilingScheme,
  ImageryLayer,
  Math as CesiumMath,
  UrlTemplateImageryProvider,
  WebMercatorTilingScheme,
} from 'cesium';

/** AWS Open Data "Terrain Tiles" (Mapzen terrarium encoding), free and keyless. */
export const TERRARIUM_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
const TERRARIUM_CREDIT =
  'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a> (SRTM, GMTED, ETOPO1 and others)';

/** Sentinel-2 cloudless 2016 by EOX, CC BY 4.0. */
const S2_URL = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';
const S2_CREDIT =
  '<a href="https://s2maps.eu" target="_blank" rel="noopener">Sentinel-2 cloudless</a> by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016)';

const TILE = 256;

type Elevation = Float32Array;

/** Fetches and decodes terrarium tiles with a small LRU cache shared by terrain and hillshade. */
class TerrariumSource {
  private cache = new Map<string, Promise<Elevation | null>>();

  constructor(private readonly url = TERRARIUM_URL, readonly maxZoom = 13) {}

  tile(z: number, x: number, y: number): Promise<Elevation | null> {
    const n = 1 << z;
    const xx = ((x % n) + n) % n;
    if (y < 0 || y >= n) return Promise.resolve(null);
    const key = `${z}/${xx}/${y}`;
    let hit = this.cache.get(key);
    if (hit) {
      this.cache.delete(key);
      this.cache.set(key, hit);
      return hit;
    }
    hit = this.load(z, xx, y);
    this.cache.set(key, hit);
    if (this.cache.size > 400) this.cache.delete(this.cache.keys().next().value!);
    return hit;
  }

  private async load(z: number, x: number, y: number): Promise<Elevation | null> {
    try {
      const res = await fetch(this.url.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)));
      if (!res.ok) return null;
      const bitmap = await createImageBitmap(await res.blob());
      const canvas = new OffscreenCanvas(TILE, TILE);
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(bitmap, 0, 0, TILE, TILE);
      const px = ctx.getImageData(0, 0, TILE, TILE).data;
      const out = new Float32Array(TILE * TILE);
      for (let i = 0; i < out.length; i++) {
        out[i] = px[i * 4]! * 256 + px[i * 4 + 1]! + px[i * 4 + 2]! / 256 - 32768;
      }
      return out;
    } catch {
      return null;
    }
  }
}

function lonLatToMercatorPixel(lonDeg: number, latDeg: number, z: number): [number, number] {
  const n = (1 << z) * TILE;
  const lat = CesiumMath.toRadians(Math.max(-85.05, Math.min(85.05, latDeg)));
  return [((lonDeg + 180) / 360) * n, ((1 - Math.log(Math.tan(lat) + 1 / Math.cos(lat)) / Math.PI) / 2) * n];
}

/** 3D terrain from terrarium tiles, resampled onto Cesium's geographic heightmap grid. Sea floor is flattened to 0. */
export function createTerrain(source = new TerrariumSource(), samples = 65): CustomHeightmapTerrainProvider {
  const scheme = new GeographicTilingScheme();
  return new CustomHeightmapTerrainProvider({
    width: samples,
    height: samples,
    tilingScheme: scheme,
    credit: new Credit(TERRARIUM_CREDIT),
    callback: async (x, y, level) => {
      const rect = scheme.tileXYToRectangle(x, y, level);
      const z = Math.min(level + 1, source.maxZoom);
      const west = CesiumMath.toDegrees(rect.west);
      const east = CesiumMath.toDegrees(rect.east);
      const north = CesiumMath.toDegrees(rect.north);
      const south = CesiumMath.toDegrees(rect.south);
      const pixels: [number, number][] = [];
      const needed = new Map<string, [number, number]>();
      for (let j = 0; j < samples; j++) {
        const lat = north - (j / (samples - 1)) * (north - south);
        for (let i = 0; i < samples; i++) {
          const lon = west + (i / (samples - 1)) * (east - west);
          const p = lonLatToMercatorPixel(lon, lat, z);
          pixels.push(p);
          const tx = Math.floor(p[0] / TILE);
          const ty = Math.floor(p[1] / TILE);
          needed.set(`${tx}/${ty}`, [tx, ty]);
        }
      }
      const tiles = new Map<string, Elevation | null>();
      await Promise.all([...needed].map(async ([k, [tx, ty]]) => tiles.set(k, await source.tile(z, tx, ty))));
      const heights = new Float32Array(samples * samples);
      pixels.forEach(([px, py], idx) => {
        const tx = Math.floor(px / TILE);
        const ty = Math.floor(py / TILE);
        const data = tiles.get(`${tx}/${ty}`);
        if (!data) return;
        const ix = Math.min(TILE - 1, Math.floor(px - tx * TILE));
        const iy = Math.min(TILE - 1, Math.floor(py - ty * TILE));
        heights[idx] = Math.max(0, data[iy * TILE + ix]!);
      });
      return heights;
    },
  });
}

type Painter = (elev: Elevation, shadeAt: (i: number, j: number) => number, img: ImageData) => void;

/** Imagery layer rendered in the browser from terrarium tiles (same Web Mercator grid, so tiles map 1:1). */
function computedLayer(source: TerrariumSource, zFactor: number, paint: Painter, options: ImageryLayer.ConstructorOptions = {}): ImageryLayer {
  const provider = new UrlTemplateImageryProvider({
    url: TERRARIUM_URL,
    tilingScheme: new WebMercatorTilingScheme(),
    maximumLevel: source.maxZoom,
    tileWidth: TILE,
    tileHeight: TILE,
  });
  const azimuth = CesiumMath.toRadians(315);
  const zenith = CesiumMath.toRadians(45);
  (provider as unknown as { requestImage: (x: number, y: number, level: number) => Promise<HTMLCanvasElement> }).requestImage =
    async (x, y, level) => {
      const canvas = document.createElement('canvas');
      canvas.width = TILE;
      canvas.height = TILE;
      const elev = await source.tile(level, x, y);
      if (!elev) return canvas;
      const n = 1 << level;
      const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / n)));
      const cell = ((40_075_016 / (TILE * n)) * Math.cos(latRad)) / zFactor;
      const at = (i: number, j: number) =>
        Math.max(0, elev[Math.min(TILE - 1, Math.max(0, j)) * TILE + Math.min(TILE - 1, Math.max(0, i))]!);
      const shadeAt = (i: number, j: number) => {
        const dzdx = (at(i + 1, j) - at(i - 1, j)) / (2 * cell);
        const dzdy = (at(i, j + 1) - at(i, j - 1)) / (2 * cell);
        const slope = Math.atan(Math.hypot(dzdx, dzdy));
        const aspect = Math.atan2(dzdy, -dzdx);
        return Math.cos(zenith) * Math.cos(slope) + Math.sin(zenith) * Math.sin(slope) * Math.cos(azimuth - aspect);
      };
      const ctx = canvas.getContext('2d')!;
      const img = ctx.createImageData(TILE, TILE);
      paint(elev, shadeAt, img);
      ctx.putImageData(img, 0, 0);
      return canvas;
    };
  return new ImageryLayer(provider, options);
}

/** Transparent shadows and highlights to lay over satellite imagery. */
export function createHillshade(source: TerrariumSource, zFactor = 2): ImageryLayer {
  return computedLayer(
    source,
    zFactor,
    (elev, shadeAt, img) => {
      for (let j = 0; j < TILE; j++) {
        for (let i = 0; i < TILE; i++) {
          if (elev[j * TILE + i]! <= 0) continue;
          const shade = shadeAt(i, j);
          const o = (j * TILE + i) * 4;
          if (shade < 0.72) {
            img.data[o + 3] = Math.min(170, (0.72 - shade) * 300);
          } else if (shade > 0.86) {
            img.data[o] = img.data[o + 1] = img.data[o + 2] = 255;
            img.data[o + 3] = Math.min(70, (shade - 0.86) * 500);
          }
        }
      }
    },
    { alpha: 0.7 },
  );
}

type RGB = [number, number, number];
interface Palette {
  stops: [number, RGB][];
  water: RGB;
  /** Base brightness and hillshade strength. */
  ambient: number;
  relief: number;
}

/** Hypsometric tint stops (metres → RGB) in a muted parchment palette, like a printed campaign map. */
const TINT: [number, RGB][] = [
  [0, [236, 228, 204]],
  [200, [226, 216, 184]],
  [600, [214, 196, 158]],
  [1200, [196, 172, 132]],
  [2000, [176, 152, 118]],
  [3500, [160, 142, 120]],
  [5000, [232, 228, 222]],
];
export const CAMPAIGN_MAP: Palette = { stops: TINT, water: [170, 196, 206], ambient: 0.62, relief: 0.5 };

/** Sand-table palette: sandy olive lowlands, ochre and brown uplands, saturated water, strong relief. */
export const SAND_TABLE: Palette = {
  stops: [
    [0, [196, 190, 138]],
    [150, [206, 192, 136]],
    [500, [204, 172, 116]],
    [1000, [184, 142, 96]],
    [1800, [156, 116, 80]],
    [3000, [138, 108, 88]],
    [4500, [236, 232, 226]],
  ],
  water: [82, 136, 178],
  ambient: 0.5,
  relief: 0.72,
};

function tint(stops: [number, RGB][], e: number): RGB {
  for (let k = 1; k < stops.length; k++) {
    const [h1, c1] = stops[k]!;
    const [h0, c0] = stops[k - 1]!;
    if (e <= h1) {
      const f = (e - h0) / (h1 - h0);
      return [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f];
    }
  }
  return stops[stops.length - 1]![1];
}

/** Opaque shaded relief (elevation tint × hillshade) for the campaign-map and sand-table styles. */
export function createRelief(source: TerrariumSource, zFactor = 2, palette: Palette = CAMPAIGN_MAP): ImageryLayer {
  return computedLayer(source, zFactor, (elev, shadeAt, img) => {
    for (let j = 0; j < TILE; j++) {
      for (let i = 0; i < TILE; i++) {
        const e = elev[j * TILE + i]!;
        const o = (j * TILE + i) * 4;
        img.data[o + 3] = 255;
        if (e <= 0) {
          [img.data[o], img.data[o + 1], img.data[o + 2]] = palette.water;
          continue;
        }
        const light = palette.ambient + palette.relief * Math.max(0, shadeAt(i, j));
        const c = tint(palette.stops, e);
        img.data[o] = Math.min(255, c[0] * light);
        img.data[o + 1] = Math.min(255, c[1] * light);
        img.data[o + 2] = Math.min(255, c[2] * light);
      }
    }
  });
}

/** `satellite`: Sentinel-2 cloudless with hillshade; `map`: shaded-relief campaign map; `sandtable`: 3D game board. */
export type BasemapStyle = 'satellite' | 'map' | 'sandtable';

export function createSatellite(): ImageryLayer {
  return new ImageryLayer(
    new UrlTemplateImageryProvider({ url: S2_URL, maximumLevel: 15, credit: new Credit(S2_CREDIT) }),
    { saturation: 0.85, brightness: 1.05, contrast: 1.05 },
  );
}

export { TerrariumSource };
