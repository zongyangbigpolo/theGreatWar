import {
  activePhaseIndex,
  formatPeriod,
  formatSeconds,
  SPEEDS,
  tr,
  trMaybe,
  type Catalog,
  type Lang,
  type Player,
  type PlayerState,
  type ResolvedSourceRef,
  type Scene,
} from '@tgw/core';
import { el, esc } from './dom';
import { Strings, type UiStrings } from './strings';

export { Strings, type UiStrings } from './strings';

export type BasemapChoice = 'satellite' | 'map' | 'sandtable';

export interface AppUiCallbacks {
  onSelectBattle(id: string): void;
  onBasemapChange(style: BasemapChoice): void;
  onLangChange(lang: Lang): void;
  onPhaseCamera(index: number): void;
  onResetView(): void;
}

export interface AppUiOptions {
  strings: Record<Lang, UiStrings>;
  lang: Lang;
  basemap: BasemapChoice;
  callbacks: AppUiCallbacks;
}

/** Renders the application chrome around a map container. Framework-free and engine-agnostic. */
export class AppUi {
  readonly mapContainer: HTMLElement;
  private readonly s: Strings;
  private readonly root: HTMLElement;
  private readonly list: HTMLElement;
  private readonly info: HTMLElement;
  private readonly narrative: HTMLElement;
  private readonly timeline: HTMLElement;
  private readonly legend: HTMLElement;
  private catalog?: Catalog;
  private scene?: Scene;
  private player?: Player;
  private unsubscribe?: () => void;
  private phaseIdx = -2;
  private currentId?: string;
  private basemap: BasemapChoice;
  autoCamera = true;

  constructor(host: HTMLElement, private readonly options: AppUiOptions) {
    this.s = new Strings(options.strings, options.lang);
    this.basemap = options.basemap;
    this.root = el('div', 'tgw-app');
    this.mapContainer = el('div', 'tgw-map');
    const side = el('aside', 'tgw-sidebar');
    this.list = el('nav', 'tgw-list');
    this.info = el('section', 'tgw-info');
    this.narrative = el('section', 'tgw-narrative');
    this.timeline = el('footer', 'tgw-timeline');
    this.legend = el('div', 'tgw-legend');
    side.append(this.renderBrand(), this.list);
    this.root.append(this.mapContainer, side, this.info, this.narrative, this.legend, this.timeline);
    host.replaceChildren(this.root);
    document.addEventListener('keydown', (e) => this.onKey(e));
  }

  get lang(): Lang {
    return this.s.lang;
  }

  setLang(lang: Lang) {
    this.s.lang = lang;
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    this.root.querySelector('.tgw-brand')?.replaceWith(this.renderBrand());
    this.renderList();
    if (this.scene) this.renderScene();
  }

  setCatalog(catalog: Catalog) {
    this.catalog = catalog;
    this.renderList();
  }

  setScene(scene: Scene, player: Player) {
    this.unsubscribe?.();
    this.scene = scene;
    this.player = player;
    this.currentId = scene.id;
    this.phaseIdx = -2;
    this.renderList();
    this.renderScene();
    this.unsubscribe = player.subscribe((state) => this.onTick(state));
  }

  private renderBrand(): HTMLElement {
    const brand = el('header', 'tgw-brand');
    brand.innerHTML = `<h1>${esc(this.s.t('app.title'))}</h1><p>${esc(this.s.t('app.subtitle'))}</p>`;
    const switcher = el('div', 'tgw-lang');
    for (const lang of ['zh', 'en'] as const) {
      const b = el('button', lang === this.lang ? 'active' : '', lang === 'zh' ? '中文' : 'EN');
      b.type = 'button';
      b.addEventListener('click', () => this.options.callbacks.onLangChange(lang));
      switcher.append(b);
    }
    const style = el('div', 'tgw-style');
    for (const choice of ['satellite', 'map', 'sandtable'] as const) {
      const b = el('button', choice === this.basemap ? 'active' : '', esc(this.s.t(`style.${choice}`)));
      b.type = 'button';
      b.addEventListener('click', () => {
        if (choice === this.basemap) return;
        this.basemap = choice;
        style.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === b));
        this.options.callbacks.onBasemapChange(choice);
      });
      style.append(b);
    }
    brand.append(switcher, style);
    return brand;
  }

  private renderList() {
    if (!this.catalog) return;
    const { wars, battles } = this.catalog;
    const byId = new Map(battles.map((b) => [b.id, b]));
    const grouped = new Set(wars.flatMap((w) => w.battles));
    const item = (id: string) => {
      const b = byId.get(id);
      if (!b) return '';
      const active = id === this.currentId ? ' class="active" aria-current="true"' : '';
      return `<li><button type="button" data-battle="${esc(id)}"${active}><span>${esc(tr(b.name, this.lang))}</span><small>${esc(
        formatPeriod(b.range.start, b.range.end, this.lang),
      )}</small></button></li>`;
    };
    const sections = wars.map(
      (w) => `<section><h2>${esc(tr(w.name, this.lang))}</h2><ul>${w.battles.map(item).join('')}</ul></section>`,
    );
    const loose = battles.filter((b) => !grouped.has(b.id));
    if (loose.length) sections.push(`<section><h2>${esc(this.s.t('list.other'))}</h2><ul>${loose.map((b) => item(b.id)).join('')}</ul></section>`);
    this.list.innerHTML = `<h2 class="tgw-list-title">${esc(this.s.t('list.title'))}</h2>${sections.join('')}`;
    this.list.querySelectorAll<HTMLButtonElement>('button[data-battle]').forEach((b) =>
      b.addEventListener('click', () => this.options.callbacks.onSelectBattle(b.dataset.battle!)),
    );
  }

  private renderScene() {
    const scene = this.scene!;
    const L = this.lang;
    const sides = new Map(scene.sides.map((s) => [s.id, s]));
    const swatch = (id: string) => `<i class="tgw-swatch" style="background:${esc(sides.get(id)?.color ?? '#888')}"></i>`;
    const bySide = <T extends { side: string }>(items: T[], render: (x: T) => string) =>
      scene.sides
        .map((s) => {
          const rows = items.filter((x) => x.side === s.id).map(render);
          return rows.length ? `<h4>${swatch(s.id)}${esc(tr(s.name, L))}</h4><ul>${rows.join('')}</ul>` : '';
        })
        .join('');

    this.info.innerHTML = `
      <h2>${esc(tr(scene.name, L))}</h2>
      <p class="tgw-meta">${esc(formatPeriod(scene.range.start, scene.range.end, L))} · ${esc(tr(scene.location, L))}</p>
      <p>${esc(tr(scene.summary, L))}</p>
      <details open><summary>${esc(this.s.t('info.result'))}</summary><p>${esc(tr(scene.result, L))}</p>
        ${bySide(scene.casualties, (c) => `<li>${esc(tr(c.text, L))}</li>`)}</details>
      <details><summary>${esc(this.s.t('info.commanders'))}</summary>
        ${bySide(scene.commanders, (c) => `<li>${esc(tr(c.name, L))}${c.role ? ` <small>${esc(tr(c.role, L))}</small>` : ''}</li>`)}</details>
      <details><summary>${esc(this.s.t('info.forces'))}</summary>
        ${bySide(scene.forces, (f) => `<li>${esc(tr(f.name, L))}${f.strength ? ` <small>${esc(tr(f.strength, L))}</small>` : ''}${f.note ? `<br><small>${esc(tr(f.note, L))}</small>` : ''}</li>`)}</details>
      <details><summary>${esc(this.s.t('info.sources'))}</summary><ol class="tgw-sources">${scene.sources.map((r) => `<li>${this.sourceHtml(r)}</li>`).join('')}</ol></details>
      <p class="tgw-note">${esc(scene.note ? tr(scene.note, L) : this.s.t('info.schematic'))}</p>`;

    this.legend.innerHTML = `${scene.sides
      .map((s) => `<span>${swatch(s.id)}${esc(tr(s.short ?? s.name, L))}</span>`)
      .join('')}<span class="tgw-legend-hint">${esc(this.s.t('legend.faded'))}</span>`;

    this.renderTimeline();
    this.phaseIdx = -2;
    if (this.player) this.onTick({ t: this.player.t, playing: this.player.playing, speed: this.player.speed });
  }

  private sourceHtml(r: ResolvedSourceRef): string {
    const s = r.source;
    const title = tr(s.title, this.lang);
    const zh = this.lang === 'zh';
    const author = s.author ? `${esc(tr(s.author, this.lang))}${zh ? '：' : ', '}` : '';
    const pub = [trMaybe(s.publisher, this.lang), s.year].filter(Boolean).join(zh ? '，' : ', ');
    const linked = s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(title)}</a>` : esc(title);
    const pubHtml = pub ? (zh ? `（${esc(pub)}）` : ` (${esc(pub)})`) : '';
    return `${author}${linked}${pubHtml}${r.loc ? ` · ${esc(trMaybe(r.loc, this.lang))}` : ''}`;
  }

  private renderTimeline() {
    const scene = this.scene!;
    const { start, end } = scene.range;
    const span = Math.max(1, end - start);
    const ticks = scene.phases
      .map(
        (p, i) =>
          `<button type="button" class="tgw-tick" data-phase="${i}" style="left:${((p.t - start) / span) * 100}%" title="${esc(
            `${formatSeconds(p.t, this.lang, scene.precision)} · ${tr(p.title, this.lang)}`,
          )}"></button>`,
      )
      .join('');
    this.timeline.innerHTML = `
      <div class="tgw-controls">
        <button type="button" data-act="prev" title="${esc(this.s.t('tl.prev'))}">⏮</button>
        <button type="button" data-act="play" class="tgw-play" title="${esc(this.s.t('tl.play'))}">▶</button>
        <button type="button" data-act="next" title="${esc(this.s.t('tl.next'))}">⏭</button>
        <select data-act="speed" title="${esc(this.s.t('tl.speed'))}">${SPEEDS.map((v) => `<option value="${v}"${v === 1 ? ' selected' : ''}>${v}×</option>`).join('')}</select>
        <label class="tgw-auto"><input type="checkbox" data-act="auto"${this.autoCamera ? ' checked' : ''}> ${esc(this.s.t('tl.autoCamera'))}</label>
        <button type="button" data-act="reset" title="${esc(this.s.t('tl.reset'))}">⌖</button>
        <output class="tgw-date"></output>
      </div>
      <div class="tgw-track"><input type="range" min="${start}" max="${end}" step="any" aria-label="${esc(this.s.t('tl.scrub'))}"><div class="tgw-ticks">${ticks}</div></div>`;

    const player = this.player!;
    const q = <T extends Element>(sel: string) => this.timeline.querySelector<T>(sel)!;
    q<HTMLInputElement>('input[type=range]').addEventListener('input', (e) => player.seek(Number((e.target as HTMLInputElement).value)));
    q('[data-act=play]').addEventListener('click', () => player.toggle());
    q('[data-act=prev]').addEventListener('click', () => this.stepPhase(-1));
    q('[data-act=next]').addEventListener('click', () => this.stepPhase(1));
    q('[data-act=reset]').addEventListener('click', () => this.options.callbacks.onResetView());
    q<HTMLSelectElement>('[data-act=speed]').value = String(player.speed);
    q<HTMLSelectElement>('[data-act=speed]').addEventListener('change', (e) => player.setSpeed(Number((e.target as HTMLSelectElement).value)));
    q<HTMLInputElement>('[data-act=auto]').addEventListener('change', (e) => (this.autoCamera = (e.target as HTMLInputElement).checked));
    this.timeline.querySelectorAll<HTMLButtonElement>('.tgw-tick').forEach((b) =>
      b.addEventListener('click', () => this.goToPhase(Number(b.dataset.phase))),
    );
  }

  private goToPhase(i: number) {
    const phase = this.scene?.phases[i];
    if (!phase || !this.player) return;
    this.player.seek(phase.t);
    this.options.callbacks.onPhaseCamera(i);
  }

  private stepPhase(dir: 1 | -1) {
    if (!this.scene || !this.player) return;
    const cur = activePhaseIndex(this.scene, this.player.t);
    const target = dir > 0 ? cur + 1 : this.scene.phases[cur]?.t === this.player.t ? cur - 1 : cur;
    this.goToPhase(Math.min(this.scene.phases.length - 1, Math.max(0, target)));
  }

  private onTick(state: PlayerState) {
    const scene = this.scene;
    if (!scene) return;
    const range = this.timeline.querySelector<HTMLInputElement>('input[type=range]');
    if (range && document.activeElement !== range) range.value = String(state.t);
    const date = this.timeline.querySelector('.tgw-date');
    if (date) date.textContent = formatSeconds(state.t, this.lang, scene.precision);
    const play = this.timeline.querySelector('.tgw-play');
    if (play) {
      play.textContent = state.playing ? '❚❚' : '▶';
      play.setAttribute('title', this.s.t(state.playing ? 'tl.pause' : 'tl.play'));
    }

    const idx = activePhaseIndex(scene, state.t);
    if (idx === this.phaseIdx) return;
    const changedDuringPlay = state.playing && this.phaseIdx !== -2;
    this.phaseIdx = idx;
    this.timeline.querySelectorAll('.tgw-tick').forEach((b, i) => b.classList.toggle('active', i === idx));
    this.renderNarrative(idx);
    if (changedDuringPlay && idx >= 0 && this.autoCamera) this.options.callbacks.onPhaseCamera(idx);
  }

  private renderNarrative(idx: number) {
    const scene = this.scene!;
    const L = this.lang;
    const phase = scene.phases[idx];
    if (!phase) {
      this.narrative.innerHTML = `<h3>${esc(tr(scene.name, L))}</h3><p>${esc(this.s.t('narrative.start'))}</p>`;
      return;
    }
    const refs = phase.sources.length
      ? `<p class="tgw-phase-src">${esc(this.s.t('narrative.source'))}${phase.sources.map((r) => this.sourceHtml(r)).join(this.lang === 'zh' ? '；' : '; ')}</p>`
      : '';
    this.narrative.innerHTML = `
      <p class="tgw-phase-no">${esc(this.s.t('narrative.phase', { n: idx + 1, total: scene.phases.length }))} · ${esc(
        formatSeconds(phase.t, L, scene.precision),
      )}</p>
      <h3>${esc(tr(phase.title, L))}</h3>
      <p>${esc(tr(phase.text, L))}</p>${refs}`;
  }

  private onKey(e: KeyboardEvent) {
    if (!this.player || (e.target as HTMLElement)?.closest?.('input,select,textarea')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      this.player.toggle();
    } else if (e.key === 'ArrowRight') this.stepPhase(1);
    else if (e.key === 'ArrowLeft') this.stepPhase(-1);
  }
}
