import type { Action } from './world';

export type Command = Action | 'start' | 'pause' | 'mute';

const KEY_MAP: Record<string, Command> = {
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ArrowUp: 'jump',
  KeyW: 'jump',
  Space: 'jump',
  ArrowDown: 'slide',
  KeyS: 'slide',
  Enter: 'start',
  KeyP: 'pause',
  Escape: 'pause',
  KeyM: 'mute',
};

const SWIPE_MIN = 30;

/** Turns keyboard presses and touch swipes into game commands. */
export function bindInput(target: HTMLElement, onCommand: (c: Command) => void): void {
  window.addEventListener('keydown', (e) => {
    const command = KEY_MAP[e.code];
    if (!command || e.repeat) return;
    e.preventDefault();
    onCommand(command);
  });

  let start: { x: number; y: number } | null = null;
  target.addEventListener(
    'touchstart',
    (e) => {
      const t = e.changedTouches[0];
      start = { x: t.clientX, y: t.clientY };
    },
    { passive: true },
  );
  target.addEventListener('touchend', (e) => {
    if (!start) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) {
      onCommand('start');
      return;
    }
    e.preventDefault();
    if (Math.abs(dx) > Math.abs(dy)) onCommand(dx < 0 ? 'left' : 'right');
    else onCommand(dy < 0 ? 'jump' : 'slide');
  });
}
