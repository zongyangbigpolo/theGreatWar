export interface PlayerState {
  t: number;
  playing: boolean;
  speed: number;
}

export const SPEEDS = [0.25, 0.5, 1, 2, 4] as const;

/**
 * Engine-agnostic playback clock in timeline seconds. The host calls `tick` from its
 * animation loop; at speed 1 the whole range plays in `durationSec` real seconds.
 */
export class Player {
  private state: PlayerState;
  private listeners = new Set<(s: PlayerState) => void>();
  readonly start: number;
  readonly end: number;
  readonly baseRate: number;

  constructor(range: { start: number; end: number }, durationSec = 60) {
    this.start = range.start;
    this.end = Math.max(range.end, range.start + 1);
    this.baseRate = (this.end - this.start) / durationSec;
    this.state = { t: range.start, playing: false, speed: 1 };
  }

  get t(): number {
    return this.state.t;
  }

  get playing(): boolean {
    return this.state.playing;
  }

  get speed(): number {
    return this.state.speed;
  }

  subscribe(fn: (s: PlayerState) => void): () => void {
    this.listeners.add(fn);
    fn({ ...this.state });
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const snapshot = { ...this.state };
    for (const fn of this.listeners) fn(snapshot);
  }

  seek(t: number) {
    this.state.t = Math.min(this.end, Math.max(this.start, t));
    this.emit();
  }

  play() {
    if (this.state.t >= this.end) this.state.t = this.start;
    this.state.playing = true;
    this.emit();
  }

  pause() {
    this.state.playing = false;
    this.emit();
  }

  toggle() {
    if (this.state.playing) this.pause();
    else this.play();
  }

  setSpeed(speed: number) {
    this.state.speed = speed;
    this.emit();
  }

  tick(dtMs: number) {
    if (!this.state.playing) return;
    const next = this.state.t + (dtMs / 1000) * this.baseRate * this.state.speed;
    if (next >= this.end) {
      this.state.t = this.end;
      this.state.playing = false;
    } else {
      this.state.t = next;
    }
    this.emit();
  }
}
