import { CONFIG } from './config';
import { OBSTACLE_SPECS, playerHeight, type Cell, type Obstacle, type World } from './world';

const CAM_HEIGHT = 3.4;
const CAM_BACK = 5.5;
const FAR_Z = 140;
const TILE = 5;

interface Building {
  x: number;
  w: number;
  h: number;
  layer: 0 | 1;
  windows: { x: number; y: number; lit: boolean }[];
}

interface Point {
  x: number;
  y: number;
}

/** Draws the world with a simple pinhole-camera projection on a 2D canvas. */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  /** Horizontal and vertical focal lengths. They differ on tall phone screens. */
  private focal = 1;
  private focalY = 1;
  private horizon = 0;
  private readonly skyline: Building[];

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not supported in this browser.');
    this.ctx = ctx;
    this.skyline = makeSkyline();
    this.resize();
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.focal = Math.min(this.height * 0.75, this.width * 0.6);
    // On portrait screens, stretch vertically a little so the track isn't squashed at the bottom.
    this.focalY = Math.min(this.height * 0.75, this.focal * 1.5);
    this.horizon = this.height * 0.87 - (CAM_HEIGHT / CAM_BACK) * this.focalY;
  }

  /** Maps a world point to the screen. `s` and `sy` are pixels per world unit at that depth. */
  private project(x: number, y: number, z: number): Point & { s: number; sy: number } {
    const depth = Math.max(z + CAM_BACK, 0.1);
    const s = this.focal / depth;
    const sy = this.focalY / depth;
    return { x: this.width / 2 + x * s, y: this.horizon + (CAM_HEIGHT - y) * sy, s, sy };
  }

  draw(world: World): void {
    this.drawSky(world);
    this.drawRoof(world);

    type Drawable = { z: number; draw: () => void };
    const items: Drawable[] = [];
    for (const o of world.obstacles) items.push({ z: o.z, draw: () => this.drawObstacle(o, world.time) });
    for (const c of world.cells) if (!c.taken) items.push({ z: c.z, draw: () => this.drawCell(c, world.time) });
    items.push({ z: 0.01, draw: () => this.drawPlayer(world) });
    items.sort((a, b) => b.z - a.z);
    for (const item of items) item.draw();

    this.drawFog();
  }

  private drawSky(world: World): void {
    const { ctx, width, horizon } = this;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#1b1445');
    sky.addColorStop(0.55, '#5b2a6e');
    sky.addColorStop(1, '#f28a5b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, horizon + 2);

    // The street far below the rooftops, fading into the evening haze.
    const below = ctx.createLinearGradient(0, horizon, 0, this.height);
    below.addColorStop(0, '#c9706a');
    below.addColorStop(0.18, '#3d2457');
    below.addColorStop(1, '#140f30');
    ctx.fillStyle = below;
    ctx.fillRect(0, horizon, width, this.height - horizon);

    // Low evening moon.
    ctx.fillStyle = 'rgba(255, 236, 200, 0.9)';
    ctx.beginPath();
    ctx.arc(width * 0.78, horizon * 0.35, Math.max(18, width * 0.025), 0, Math.PI * 2);
    ctx.fill();

    // Two layers of city silhouettes that shift slightly as the player changes lanes.
    const sway = world.player.x;
    for (const layer of [0, 1] as const) {
      const parallax = layer === 0 ? 8 : 22;
      ctx.fillStyle = layer === 0 ? '#3a2558' : '#24183d';
      for (const b of this.skyline) {
        if (b.layer !== layer) continue;
        const bx = b.x * width - sway * parallax;
        const bh = b.h * horizon;
        ctx.fillRect(bx, horizon - bh, b.w * width, bh + 2);
        if (layer === 1) {
          for (const win of b.windows) {
            if (!win.lit) continue;
            ctx.fillStyle = 'rgba(255, 210, 120, 0.75)';
            ctx.fillRect(bx + win.x * b.w * width, horizon - bh + win.y * bh, 3, 4);
          }
          ctx.fillStyle = '#24183d';
        }
      }
    }
  }

  private quad(a: Point, b: Point, c: Point, d: Point, fill: string): void {
    const { ctx } = this;
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.closePath();
    ctx.fill();
  }

  private drawRoof(world: World): void {
    const half = CONFIG.laneWidth * 1.5;
    const nearZ = -CAM_BACK + 0.6;
    const offset = world.distance % (TILE * 2);

    // Alternating roof tiles give a sense of speed.
    for (let z = nearZ - offset; z < FAR_Z; z += TILE) {
      const z0 = Math.max(z, nearZ);
      const z1 = z + TILE;
      const even = Math.floor((z + offset + 1000 * TILE) / TILE) % 2 === 0;
      this.quad(
        this.project(-half, 0, z0),
        this.project(half, 0, z0),
        this.project(half, 0, z1),
        this.project(-half, 0, z1),
        even ? '#4a4560' : '#433e58',
      );
    }

    // Raised ledges on both sides.
    for (const side of [-1, 1]) {
      const inner = side * half;
      const outer = side * (half + 0.5);
      this.quad(
        this.project(inner, 0, nearZ),
        this.project(inner, 0.35, nearZ),
        this.project(inner, 0.35, FAR_Z),
        this.project(inner, 0, FAR_Z),
        '#2d2840',
      );
      this.quad(
        this.project(inner, 0.35, nearZ),
        this.project(outer, 0.35, nearZ),
        this.project(outer, 0.35, FAR_Z),
        this.project(inner, 0.35, FAR_Z),
        '#6d6690',
      );
    }

    // Dashed lane markings.
    const dash = 3;
    const dashOffset = world.distance % (dash * 2);
    const dashColor = 'rgba(255, 214, 102, 0.55)';
    for (const lx of [-0.5, 0.5]) {
      const x = lx * CONFIG.laneWidth;
      for (let z = nearZ - dashOffset; z < FAR_Z; z += dash * 2) {
        const z0 = Math.max(z, nearZ);
        const z1 = z + dash;
        if (z1 <= nearZ) continue;
        this.quad(
          this.project(x - 0.06, 0, z0),
          this.project(x + 0.06, 0, z0),
          this.project(x + 0.06, 0, z1),
          this.project(x - 0.06, 0, z1),
          dashColor,
        );
      }
    }
  }

  /** Draws a box with its visible faces. x is world x (not lane units). */
  private box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, front: string, top: string, side: string): void {
    const p = (x: number, y: number, z: number) => this.project(x, y, z);
    if (x0 > 0) this.quad(p(x0, y0, z0), p(x0, y1, z0), p(x0, y1, z1), p(x0, y0, z1), side);
    if (x1 < 0) this.quad(p(x1, y0, z0), p(x1, y1, z0), p(x1, y1, z1), p(x1, y0, z1), side);
    if (y1 < CAM_HEIGHT) this.quad(p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1), top);
    this.quad(p(x0, y0, z0), p(x1, y0, z0), p(x1, y1, z0), p(x0, y1, z0), front);
  }

  private drawObstacle(o: Obstacle, time: number): void {
    if (o.z > FAR_Z || o.z + OBSTACLE_SPECS[o.kind].depth < -CAM_BACK + 0.6) return;
    const cx = o.lane * CONFIG.laneWidth;
    const spec = OBSTACLE_SPECS[o.kind];
    const z0 = Math.max(o.z, -CAM_BACK + 0.6);
    const z1 = o.z + spec.depth;
    const { ctx } = this;

    if (o.kind === 'crate') {
      const w = 0.75;
      this.shadow(cx, z0 + spec.depth / 2, 0.85);
      this.box(cx - w, cx + w, 0, spec.top, z0, z1, '#c9783b', '#e59a55', '#9c5a2b');
      // Strapping on the front face.
      const a = this.project(cx - w, 0, z0);
      const b = this.project(cx + w, spec.top, z0);
      ctx.strokeStyle = '#7a4320';
      ctx.lineWidth = Math.max(1, a.s * 0.08);
      ctx.strokeRect(a.x, b.y, b.x - a.x, a.y - b.y);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.moveTo(a.x, b.y);
      ctx.lineTo(b.x, a.y);
      ctx.stroke();
    } else if (o.kind === 'drone') {
      const w = 0.95;
      const bob = Math.sin(time * 6 + o.id) * 0.05;
      const y0 = 1.15 + bob;
      const y1 = 1.75 + bob;
      this.shadow(cx, z0 + spec.depth / 2, 0.7);
      this.box(cx - w, cx + w, y0, y1, z0, z1, '#2bb3a3', '#55d6c6', '#1d7f74');
      // Warning stripe and rotors.
      const l = this.project(cx - w, (y0 + y1) / 2, z0);
      const r = this.project(cx + w, (y0 + y1) / 2, z0);
      ctx.fillStyle = '#ffde59';
      ctx.fillRect(l.x, l.y - l.sy * 0.06, r.x - l.x, l.sy * 0.12);
      ctx.fillStyle = 'rgba(230, 240, 255, 0.6)';
      for (const rx of [cx - w * 0.7, cx + w * 0.7]) {
        const rp = this.project(rx, y1 + 0.12, z0 + spec.depth / 2);
        ctx.beginPath();
        ctx.ellipse(rp.x, rp.y, rp.s * 0.45, rp.s * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      const blink = Math.sin(time * 10 + o.id) > 0;
      const lamp = this.project(cx, y0 - 0.08, z0);
      ctx.fillStyle = blink ? '#ff4d6d' : '#7a2236';
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, Math.max(1.5, lamp.s * 0.09), 0, Math.PI * 2);
      ctx.fill();
    } else {
      const w = 0.9;
      this.box(cx - w, cx + w, 0, spec.top, z0, z1, '#7f8fb3', '#a6b4d4', '#5c6a8c');
      // Vent slats.
      ctx.strokeStyle = '#4c5875';
      const a = this.project(cx - w * 0.8, 0, z0);
      const b = this.project(cx + w * 0.8, 0, z0);
      ctx.lineWidth = Math.max(1, a.s * 0.06);
      for (let y = 0.5; y < spec.top - 0.2; y += 0.35) {
        const py = this.project(0, y, z0).y;
        ctx.beginPath();
        ctx.moveTo(a.x, py);
        ctx.lineTo(b.x, py);
        ctx.stroke();
      }
    }
  }

  private drawCell(c: Cell, time: number): void {
    if (c.z > FAR_Z || c.z < -CAM_BACK + 1) return;
    const bob = Math.sin(time * 4 + c.id) * 0.1;
    const p = this.project(c.lane * CONFIG.laneWidth, c.y + bob, c.z);
    const r = p.s * 0.28;
    const { ctx } = this;
    const spin = Math.abs(Math.cos(time * 3 + c.id));
    ctx.fillStyle = 'rgba(120, 255, 200, 0.25)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7dffc4';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r);
    ctx.lineTo(p.x + r * 0.6 * spin + 1, p.y);
    ctx.lineTo(p.x, p.y + r);
    ctx.lineTo(p.x - r * 0.6 * spin - 1, p.y);
    ctx.closePath();
    ctx.fill();
  }

  private shadow(x: number, z: number, radius: number): void {
    const p = this.project(x, 0, z);
    this.ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
    this.ctx.beginPath();
    this.ctx.ellipse(p.x, p.y, radius * p.s, radius * p.s * 0.25, 0, 0, Math.PI * 2);
    this.ctx.fill();
  }

  /** Pip, the courier robot. Drawn in 2D, scaled to its spot on the track. */
  private drawPlayer(world: World): void {
    const p = world.player;
    const { ctx } = this;
    const wx = p.x * CONFIG.laneWidth;
    const z = 0;
    const shadowScale = Math.max(0.3, 1 - p.y * 0.2);
    this.shadow(wx, z, 0.55 * shadowScale);

    const base = this.project(wx, p.y, z);
    const s = base.s;
    const sliding = p.slideTime > 0;
    const h = playerHeight(p) * base.sy;
    const w = (sliding ? 1.1 : 0.8) * s;
    const lean = (p.lane - p.x) * 0.25;
    const running = p.y === 0 && !sliding && world.alive;
    const stride = running ? Math.sin(p.runPhase) : 0;

    ctx.save();
    ctx.translate(base.x, base.y);
    ctx.rotate(lean);

    // Legs.
    if (!sliding) {
      ctx.fillStyle = '#2b2f45';
      const legH = h * 0.28;
      ctx.fillRect(-w * 0.3, -legH - stride * legH * 0.3, w * 0.2, legH);
      ctx.fillRect(w * 0.1, -legH + stride * legH * 0.3, w * 0.2, legH);
    }

    // Body.
    const bodyBottom = sliding ? 0 : -h * 0.25;
    const bodyTop = -h * (sliding ? 0.75 : 0.8);
    roundRect(ctx, -w / 2, bodyTop, w, bodyBottom - bodyTop, w * 0.18, world.alive ? '#f2f4ff' : '#b9bdd6');

    // Parcel strapped on (the courier's delivery).
    const parcelW = w * 0.55;
    ctx.fillStyle = '#d08b4c';
    ctx.fillRect(-parcelW / 2, bodyTop + (bodyBottom - bodyTop) * 0.45, parcelW, (bodyBottom - bodyTop) * 0.4);
    ctx.fillStyle = '#8f5a2c';
    ctx.fillRect(-1, bodyTop + (bodyBottom - bodyTop) * 0.45, 2, (bodyBottom - bodyTop) * 0.4);

    // Head with visor.
    const headH = h * (sliding ? 0.3 : 0.22);
    const headTop = bodyTop - headH * 0.95;
    roundRect(ctx, -w * 0.42, headTop, w * 0.84, headH, w * 0.2, '#f2f4ff');
    roundRect(ctx, -w * 0.32, headTop + headH * 0.25, w * 0.64, headH * 0.45, w * 0.12, world.alive ? '#3ad1ff' : '#ff4d6d');

    // Antenna.
    ctx.strokeStyle = '#2b2f45';
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.beginPath();
    ctx.moveTo(0, headTop);
    ctx.lineTo(w * 0.1, headTop - headH * 0.5);
    ctx.stroke();
    ctx.fillStyle = '#ffde59';
    ctx.beginPath();
    ctx.arc(w * 0.1, headTop - headH * 0.5, Math.max(2, s * 0.06), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawFog(): void {
    const { ctx, width, horizon } = this;
    const fog = ctx.createLinearGradient(0, horizon - 6, 0, horizon + this.height * 0.08);
    fog.addColorStop(0, 'rgba(214, 120, 105, 0.7)');
    fog.addColorStop(1, 'rgba(214, 120, 105, 0)');
    ctx.fillStyle = fog;
    ctx.fillRect(0, horizon - 6, width, this.height * 0.08 + 6);
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  ctx.fill();
}

/** Fixed-seed skyline so the city looks the same every visit. */
function makeSkyline(): Building[] {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const buildings: Building[] = [];
  for (const layer of [0, 1] as const) {
    let x = -0.05;
    while (x < 1.05) {
      const w = 0.03 + rand() * 0.06;
      const h = layer === 0 ? 0.25 + rand() * 0.35 : 0.12 + rand() * 0.28;
      const windows = [];
      for (let i = 0; i < 6; i++) windows.push({ x: 0.15 + rand() * 0.7, y: 0.1 + rand() * 0.8, lit: rand() < 0.55 });
      buildings.push({ x, w, h, layer, windows });
      x += w + rand() * 0.015;
    }
  }
  return buildings;
}
