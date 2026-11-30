import type { Camera } from './schema';
import type { Scene } from './scene';
import type { Lang } from './text';

/**
 * Contract every map engine adapter implements. The host owns time (see Player);
 * renderers only draw the scene at the time they are given.
 */
export interface BattleRenderer {
  mount(container: HTMLElement): Promise<void>;
  load(scene: Scene): void;
  setTime(t: number): void;
  setLang(lang: Lang): void;
  flyTo(camera: Camera, durationSec?: number): void;
  destroy(): void;
}
