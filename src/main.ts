import './style.css';
import { bindInput, type Command } from './input';
import { Renderer } from './renderer';
import { Sound } from './sound';
import { loadBest, saveBest } from './storage';
import { applyAction, createWorld, score, updateWorld, type World } from './world';

type State = 'menu' | 'running' | 'paused' | 'over';

const STEP = 1 / 120;
const MAX_FRAME = 0.1;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('game');
const hud = $('hud');
const scoreEl = $('score');
const cellsEl = $('cells');
const bestEl = $('best');
const menu = $('menu');
const pauseScreen = $('paused');
const overScreen = $('over');
const finalScore = $('final-score');
const finalBest = $('final-best');
const newBest = $('new-best');
const muteBtn = $<HTMLButtonElement>('mute');

const renderer = new Renderer(canvas);
const sound = new Sound();
let world: World = createWorld();
let state: State = 'menu';
let best = loadBest();
let accumulator = 0;
let last = performance.now();

function show(screen: HTMLElement | null): void {
  for (const el of [menu, pauseScreen, overScreen]) el.hidden = el !== screen;
  hud.hidden = state === 'menu';
}

function setState(next: State): void {
  state = next;
  show({ menu, running: null, paused: pauseScreen, over: overScreen }[next]);
}

function startRun(): void {
  sound.unlock();
  world = createWorld();
  accumulator = 0;
  setState('running');
}

function endRun(): void {
  const final = score(world);
  const isBest = final > best;
  if (isBest) {
    best = final;
    saveBest(best);
  }
  finalScore.textContent = String(final);
  finalBest.textContent = String(best);
  newBest.hidden = !isBest;
  setState('over');
}

function handle(command: Command): void {
  if (command === 'mute') {
    sound.muted = !sound.muted;
    muteBtn.textContent = sound.muted ? 'Sound: off' : 'Sound: on';
    return;
  }
  if (state === 'menu' || state === 'over') {
    if (command === 'start' || command === 'jump') startRun();
    return;
  }
  if (command === 'pause' || (state === 'paused' && command === 'start')) {
    setState(state === 'paused' ? 'running' : 'paused');
    return;
  }
  if (state === 'running' && command !== 'start') {
    const event = applyAction(world.player, command);
    if (event) sound.play(event);
  }
}

function updateHud(): void {
  scoreEl.textContent = String(score(world));
  cellsEl.textContent = String(world.cellsCollected);
  bestEl.textContent = String(Math.max(best, score(world)));
}

function frame(now: number): void {
  const elapsed = Math.min((now - last) / 1000, MAX_FRAME);
  last = now;
  if (state === 'running') {
    accumulator += elapsed;
    while (accumulator >= STEP && state === 'running') {
      for (const event of updateWorld(world, STEP)) sound.play(event);
      accumulator -= STEP;
      if (!world.alive) endRun();
    }
    updateHud();
  }
  renderer.draw(world);
  requestAnimationFrame(frame);
}

bindInput(canvas, handle);
for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-action="start"]')) {
  btn.addEventListener('click', startRun);
}
$('resume').addEventListener('click', () => setState('running'));
muteBtn.addEventListener('click', () => handle('mute'));
window.addEventListener('resize', () => renderer.resize());
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state === 'running') setState('paused');
});

bestEl.textContent = String(best);
setState('menu');
requestAnimationFrame(frame);
