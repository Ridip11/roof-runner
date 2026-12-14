import { CONFIG } from './config';

export type Lane = -1 | 0 | 1;
export const LANES: readonly Lane[] = [-1, 0, 1];

/**
 * - crate: low box, jump over it
 * - drone: hovering barrier, slide under it
 * - vent:  tall rooftop vent block, change lanes
 */
export type ObstacleKind = 'crate' | 'drone' | 'vent';

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  lane: Lane;
  /** Distance ahead of the player to the obstacle's near face. */
  z: number;
}

/** Energy cells are the collectible. */
export interface Cell {
  id: number;
  lane: Lane;
  z: number;
  /** Height above the rooftop. */
  y: number;
  taken: boolean;
}

export interface Player {
  /** Lane the player is heading to. */
  lane: Lane;
  /** Actual sideways position, in lane units (-1..1). Eases toward `lane`. */
  x: number;
  y: number;
  vy: number;
  /** Seconds of slide left; 0 when not sliding. */
  slideTime: number;
  /** Drives the running animation. */
  runPhase: number;
}

export interface World {
  player: Player;
  obstacles: Obstacle[];
  cells: Cell[];
  speed: number;
  distance: number;
  cellsCollected: number;
  time: number;
  alive: boolean;
  /** z position where the next row of obstacles will be placed. */
  nextRowZ: number;
  nextId: number;
}

export type Action = 'left' | 'right' | 'jump' | 'slide';
export type GameEvent = 'jump' | 'slide' | 'move' | 'cell' | 'crash';
export type Rng = () => number;

export interface ObstacleSpec {
  bottom: number;
  top: number;
  depth: number;
}

export const OBSTACLE_SPECS: Record<ObstacleKind, ObstacleSpec> = {
  crate: { bottom: 0, top: 0.9, depth: 1.2 },
  drone: { bottom: 1.05, top: 2.4, depth: 0.8 },
  vent: { bottom: 0, top: 3.2, depth: 2.6 },
};

export function createWorld(): World {
  return {
    player: { lane: 0, x: 0, y: 0, vy: 0, slideTime: 0, runPhase: 0 },
    obstacles: [],
    cells: [],
    speed: CONFIG.startSpeed,
    distance: 0,
    cellsCollected: 0,
    time: 0,
    alive: true,
    nextRowZ: CONFIG.firstRowZ,
    nextId: 1,
  };
}

export function score(world: World): number {
  return Math.floor(world.distance) + world.cellsCollected * CONFIG.pointsPerCell;
}

export function playerHeight(p: Player): number {
  return p.slideTime > 0 ? CONFIG.slideHeight : CONFIG.standHeight;
}

export function isGrounded(p: Player): boolean {
  return p.y <= 0 && p.vy <= 0;
}

/** Applies one player input. Returns the event it caused, if any. */
export function applyAction(p: Player, action: Action): GameEvent | null {
  switch (action) {
    case 'left':
      if (p.lane > -1) {
        p.lane = (p.lane - 1) as Lane;
        return 'move';
      }
      return null;
    case 'right':
      if (p.lane < 1) {
        p.lane = (p.lane + 1) as Lane;
        return 'move';
      }
      return null;
    case 'jump':
      if (isGrounded(p)) {
        p.vy = CONFIG.jumpVelocity;
        p.slideTime = 0;
        return 'jump';
      }
      return null;
    case 'slide':
      if (isGrounded(p)) {
        p.slideTime = CONFIG.slideDuration;
      } else {
        // Mid-air: dive back down and land already sliding.
        p.vy = Math.min(p.vy, -CONFIG.jumpVelocity);
        p.slideTime = CONFIG.slideDuration;
      }
      return 'slide';
  }
}

/** Axis-aligned overlap test between the player and one obstacle. */
export function collides(p: Player, o: Obstacle): boolean {
  const spec = OBSTACLE_SPECS[o.kind];
  const half = CONFIG.playerDepth / 2;
  const zOverlap = o.z < half && o.z + spec.depth > -half;
  if (!zOverlap) return false;
  const xOverlap = Math.abs(p.x - o.lane) < 0.55;
  if (!xOverlap) return false;
  const bottom = p.y;
  const top = p.y + playerHeight(p);
  return bottom < spec.top && top > spec.bottom;
}

export interface RowPlan {
  obstacles: { kind: ObstacleKind; lane: Lane }[];
  /** Lane to place a trail of energy cells in, or null for none. */
  cellLane: Lane | null;
}

function pick<T>(items: readonly T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

/**
 * Plans one row of obstacles. There is always at least one lane with no
 * obstacle, so every row can be cleared just by switching lanes.
 * `difficulty` goes from 0 (start) to 1 (top speed).
 */
export function planRow(rng: Rng, difficulty: number): RowPlan {
  const blockedCount = rng() < 0.35 + difficulty * 0.4 ? 2 : 1;
  const lanes = [...LANES];
  // Shuffle the lanes, then block the first `blockedCount`.
  for (let i = lanes.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
  }
  const kinds: ObstacleKind[] = ['crate', 'drone', 'vent'];
  const obstacles = lanes.slice(0, blockedCount).map((lane) => ({ kind: pick(kinds, rng), lane }));
  const freeLanes = lanes.slice(blockedCount);
  const cellLane = rng() < 0.7 ? pick(freeLanes, rng) : null;
  return { obstacles, cellLane };
}

function spawnRow(world: World, z: number, rng: Rng): void {
  const difficulty = (world.speed - CONFIG.startSpeed) / (CONFIG.maxSpeed - CONFIG.startSpeed);
  const plan = planRow(rng, difficulty);
  for (const o of plan.obstacles) {
    world.obstacles.push({ id: world.nextId++, kind: o.kind, lane: o.lane, z });
  }
  if (plan.cellLane !== null) {
    for (let i = 0; i < 5; i++) {
      world.cells.push({ id: world.nextId++, lane: plan.cellLane, z: z - 2 + i * 2.2, y: 0.8, taken: false });
    }
  }
}

/** Gap between rows. Grows with speed, but more slowly, so the game gets harder. */
export function rowGap(speed: number): number {
  return 12 + speed * 0.55;
}

/** Advances the simulation by `dt` seconds and returns what happened. */
export function updateWorld(world: World, dt: number, rng: Rng = Math.random): GameEvent[] {
  const events: GameEvent[] = [];
  if (!world.alive) return events;

  const p = world.player;
  world.time += dt;
  world.speed = Math.min(CONFIG.maxSpeed, CONFIG.startSpeed + CONFIG.acceleration * world.time);
  const dz = world.speed * dt;
  world.distance += dz;

  // Ease sideways toward the target lane.
  const dx = p.lane - p.x;
  const step = CONFIG.laneSwitchSpeed * dt;
  p.x = Math.abs(dx) <= step ? p.lane : p.x + Math.sign(dx) * step;

  // Gravity.
  if (p.y > 0 || p.vy > 0) {
    p.vy -= CONFIG.gravity * dt;
    p.y += p.vy * dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
    }
  }
  p.slideTime = Math.max(0, p.slideTime - dt);
  p.runPhase += dz * 0.9;

  // Scroll the world toward the player.
  for (const o of world.obstacles) o.z -= dz;
  for (const c of world.cells) c.z -= dz;
  world.obstacles = world.obstacles.filter((o) => o.z + OBSTACLE_SPECS[o.kind].depth > CONFIG.despawnZ);
  world.cells = world.cells.filter((c) => c.z > CONFIG.despawnZ && !c.taken);

  world.nextRowZ -= dz;
  while (world.nextRowZ < CONFIG.spawnDistance) {
    spawnRow(world, world.nextRowZ, rng);
    world.nextRowZ += rowGap(world.speed);
  }

  for (const c of world.cells) {
    const top = p.y + playerHeight(p);
    if (Math.abs(c.z) < 0.7 && Math.abs(p.x - c.lane) < 0.5 && c.y > p.y - 0.3 && c.y < top + 0.3) {
      c.taken = true;
      world.cellsCollected++;
      events.push('cell');
    }
  }

  if (world.obstacles.some((o) => collides(p, o))) {
    world.alive = false;
    events.push('crash');
  }
  return events;
}
