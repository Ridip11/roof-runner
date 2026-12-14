import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { applyAction, collides, createWorld, planRow, score, updateWorld, type Obstacle } from '../src/world';

/** Deterministic random numbers for repeatable tests. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const at = (kind: Obstacle['kind'], lane: Obstacle['lane'] = 0): Obstacle => ({ id: 1, kind, lane, z: 0 });

describe('lane switching', () => {
  it('moves between lanes and stops at the edges', () => {
    const { player } = createWorld();
    expect(applyAction(player, 'left')).toBe('move');
    expect(player.lane).toBe(-1);
    expect(applyAction(player, 'left')).toBeNull();
    expect(player.lane).toBe(-1);
    applyAction(player, 'right');
    applyAction(player, 'right');
    expect(player.lane).toBe(1);
  });

  it('eases the player sideways over several frames', () => {
    const world = createWorld();
    applyAction(world.player, 'right');
    updateWorld(world, 1 / 60, () => 0.5);
    expect(world.player.x).toBeGreaterThan(0);
    expect(world.player.x).toBeLessThan(1);
    for (let i = 0; i < 30; i++) updateWorld(world, 1 / 60, () => 0.5);
    expect(world.player.x).toBe(1);
  });
});

describe('jumping and sliding', () => {
  it('cannot double jump', () => {
    const world = createWorld();
    expect(applyAction(world.player, 'jump')).toBe('jump');
    updateWorld(world, 0.05);
    expect(applyAction(world.player, 'jump')).toBeNull();
  });

  it('lands back on the roof', () => {
    const world = createWorld();
    applyAction(world.player, 'jump');
    for (let i = 0; i < 120; i++) updateWorld(world, 1 / 120, () => 0.5);
    expect(world.player.y).toBe(0);
  });

  it('sliding mid-air dives back down', () => {
    const world = createWorld();
    applyAction(world.player, 'jump');
    updateWorld(world, 0.1);
    applyAction(world.player, 'slide');
    expect(world.player.vy).toBeLessThan(0);
  });
});

describe('collisions', () => {
  it('a crate hits a running player but not a jumping one', () => {
    const { player } = createWorld();
    expect(collides(player, at('crate'))).toBe(true);
    player.y = 1;
    expect(collides(player, at('crate'))).toBe(false);
  });

  it('a drone hits a standing player but not a sliding one', () => {
    const { player } = createWorld();
    expect(collides(player, at('drone'))).toBe(true);
    player.slideTime = 0.3;
    expect(collides(player, at('drone'))).toBe(false);
  });

  it('a vent can only be avoided by changing lanes', () => {
    const { player } = createWorld();
    player.y = 2;
    expect(collides(player, at('vent'))).toBe(true);
    player.y = 0;
    player.slideTime = 0.3;
    expect(collides(player, at('vent'))).toBe(true);
    player.x = 1;
    expect(collides(player, at('vent'))).toBe(false);
  });

  it('ignores obstacles that are not level with the player', () => {
    const { player } = createWorld();
    expect(collides(player, { ...at('vent'), z: 5 })).toBe(false);
    expect(collides(player, { ...at('vent'), z: -5 })).toBe(false);
  });
});

describe('row generation', () => {
  it('always leaves at least one lane completely free', () => {
    const rng = seeded(42);
    for (let i = 0; i < 2000; i++) {
      const row = planRow(rng, i / 2000);
      const blocked = new Set(row.obstacles.map((o) => o.lane));
      expect(blocked.size).toBe(row.obstacles.length);
      expect(blocked.size).toBeLessThan(3);
      if (row.cellLane !== null) expect(blocked.has(row.cellLane)).toBe(false);
    }
  });
});

describe('a full run', () => {
  it('speeds up, scores distance and eventually ends if the player does nothing', () => {
    const world = createWorld();
    const rng = seeded(7);
    let crashed = false;
    for (let i = 0; i < 120 * 60 && !crashed; i++) {
      crashed = updateWorld(world, 1 / 120, rng).includes('crash');
    }
    expect(crashed).toBe(true);
    expect(world.alive).toBe(false);
    expect(world.speed).toBeGreaterThanOrEqual(CONFIG.startSpeed);
    expect(score(world)).toBeGreaterThanOrEqual(CONFIG.firstRowZ - 1);
    // A crashed world no longer changes.
    const distance = world.distance;
    updateWorld(world, 1, rng);
    expect(world.distance).toBe(distance);
  });
});
