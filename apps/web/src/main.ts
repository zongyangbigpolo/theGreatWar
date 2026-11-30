import 'cesium/Build/Cesium/Widgets/widgets.css';
import '@tgw/ui/styles.css';
import {
  Player,
  histDateToSeconds,
  parseHistDate,
  parseLang,
  secondsToHistDate,
  tr,
  type Catalog,
  type Lang,
  type Scene,
} from '@tgw/core';
import { CesiumRenderer, type BasemapStyle } from '@tgw/renderer-cesium';
import { AppUi } from '@tgw/ui';
import zh from '../../../locales/zh.json';
import en from '../../../locales/en.json';

const params = new URLSearchParams(location.search);
const dataUrl = (path: string) => `${import.meta.env.BASE_URL}data/${path}`;

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(dataUrl(path));
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}: ${path}`);
  return (await res.json()) as T;
}

let lang: Lang = parseLang(params.get('lang') ?? navigator.language);
let scene: Scene | undefined;
let player: Player | undefined;
let urlTimer: number | undefined;

const requestedBasemap = params.get('basemap');
let basemap: BasemapStyle = requestedBasemap === 'map' || requestedBasemap === 'sandtable' ? requestedBasemap : 'satellite';
const renderer = new CesiumRenderer({
  ionToken: params.get('ion') ?? import.meta.env.VITE_CESIUM_ION_TOKEN,
  basemap,
  terrain: params.get('terrain') !== '0',
  exaggeration: Number(params.get('exaggeration')) || 2,
  hydroUrl: dataUrl('hydro.json'),
});

const ui = new AppUi(document.getElementById('app')!, {
  strings: { zh, en },
  lang,
  basemap,
  callbacks: {
    onBasemapChange: (style) => {
      basemap = style;
      renderer.setBasemap(style);
      syncUrl();
    },
    onSelectBattle: (id) => void openBattle(id),
    onLangChange: (next) => {
      lang = next;
      ui.setLang(lang);
      renderer.setLang(lang);
      updateTitle();
      syncUrl();
    },
    onPhaseCamera: (i) => {
      const cam = scene?.phases[i]?.camera;
      if (cam) renderer.flyTo(cam);
    },
    onResetView: () => scene && renderer.flyTo(scene.camera),
  },
});
ui.setLang(lang);

function updateTitle() {
  const app = lang === 'zh' ? '大战图' : 'theGreatWar';
  document.title = scene ? `${tr(scene.name, lang)} · ${app}` : app;
}

function syncUrl() {
  window.clearTimeout(urlTimer);
  urlTimer = window.setTimeout(() => {
    const q = new URLSearchParams(location.search);
    q.set('lang', lang);
    if (basemap !== 'satellite') q.set('basemap', basemap);
    else q.delete('basemap');
    if (scene) q.set('battle', scene.id);
    if (player) q.set('t', secondsToHistDate(player.t));
    history.replaceState(null, '', `?${q.toString()}`);
  }, 300);
}

async function openBattle(id: string, at?: string | null) {
  scene = await fetchJson<Scene>(`battles/${id}.json`);
  player = new Player(scene.range, 60);
  renderer.load(scene);
  renderer.setLang(lang);
  ui.setScene(scene, player);
  player.subscribe((s) => {
    renderer.setTime(s.t);
    if (!s.playing) syncUrl();
  });
  if (at && parseHistDate(at)) player.seek(histDateToSeconds(at));
  const cam = params.get('cam')?.split(',').map(Number);
  if (cam && cam.length >= 3 && cam.every(Number.isFinite)) {
    const [lon, lat, height, heading = 0, pitch = -50] = cam as number[];
    renderer.flyTo({ lon: lon!, lat: lat!, height: height!, heading, pitch }, 0);
  }
  updateTitle();
  syncUrl();
}

let last = performance.now();
function loop(now: number) {
  player?.tick(now - last);
  last = now;
  requestAnimationFrame(loop);
}

async function start() {
  await renderer.mount(ui.mapContainer);
  const catalog = await fetchJson<Catalog>('catalog.json');
  ui.setCatalog(catalog);
  const requested = params.get('battle');
  const first = catalog.wars[0]?.battles[0] ?? catalog.battles[0]?.id;
  const id = catalog.battles.some((b) => b.id === requested) ? requested! : first;
  if (id) await openBattle(id, params.get('t'));
  requestAnimationFrame(loop);
}

start().catch((err: unknown) => {
  console.error(err);
  document.body.insertAdjacentHTML('beforeend', `<p class="tgw-error">${String(err)}</p>`);
});
