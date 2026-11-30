import { describe, expect, it } from 'vitest';
import { Player } from '../src/player';

describe('Player', () => {
  it('plays the full range in the configured duration and stops at the end', () => {
    const p = new Player({ start: 0, end: 600 }, 60);
    p.play();
    p.tick(30_000);
    expect(p.t).toBe(300);
    p.setSpeed(2);
    p.tick(30_000);
    expect(p.t).toBe(600);
    expect(p.playing).toBe(false);
  });

  it('restarts from the beginning when played at the end', () => {
    const p = new Player({ start: 0, end: 10 });
    p.seek(10);
    p.play();
    expect(p.t).toBe(0);
  });
});
