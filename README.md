# Roof Runner

A browser endless runner written in TypeScript and drawn on an HTML5 canvas. Pip, a small delivery robot, races across the city's rooftops at dusk: switch lanes, jump crates, slide under drones and collect energy cells while the pace keeps rising.

**[Play it in your browser](https://ridip11.github.io/roof-runner/)**

![Gameplay screenshot](docs/gameplay.png)

## About this project

During my undergraduate Computer Science degree I built a simple browser-based endless runner in JavaScript and TypeScript as an extra-credit project. It was where I first explored browser game development: character movement, player controls, collision detection and a basic game loop.

The original source code was lost after submission, and neither I nor my professor could recover a copy. **This repository is a rebuild made in 2026**, recreating that project from what I remember of its design and features. It is not the original code, and the commit history reflects when this rebuild was actually written.

## How to play

| Action | Keyboard | Touch |
| --- | --- | --- |
| Change lanes | `←` `→` or `A` `D` | Swipe left / right |
| Jump over crates | `↑`, `W` or `Space` | Swipe up |
| Slide under drones | `↓` or `S` | Swipe down |
| Pause | `P` or `Esc` | |
| Mute | `M` | Sound button |

Tall rooftop vents can't be jumped or slid under, so change lanes. Every row of obstacles leaves at least one lane open. Your score is the distance travelled plus 10 points per energy cell, and your best score is saved in the browser.

## Features

- Pseudo-3D track drawn with a pinhole-camera projection on a plain 2D canvas, with no game engine or image assets
- Fixed-timestep simulation (120 updates a second) kept separate from rendering, so gameplay is the same at any frame rate
- Three obstacle types with distinct counters, and procedurally generated rows that are always passable
- Speed and obstacle density rise over time
- Keyboard and swipe controls, pause on tab switch, saved high score
- Sound effects synthesized with the Web Audio API
- Unit tests for movement, collisions and row generation

## Tech stack

- TypeScript (strict mode)
- Vite for the dev server and production build
- Vitest for unit tests
- GitHub Actions to test, build and deploy to GitHub Pages

## Project structure

```
src/
  config.ts    Gameplay tuning numbers
  world.ts     Game state and rules: movement, physics, spawning, collisions (no DOM code)
  renderer.ts  Canvas drawing and the 3D-to-2D projection
  input.ts     Keyboard and swipe controls
  sound.ts     Synthesized sound effects
  storage.ts   Best-score persistence
  main.ts      Game loop and screens
tests/
  world.test.ts
```

Keeping the rules in `world.ts` free of browser APIs means the game logic can be tested on its own, without a canvas.

## Running locally

You need Node.js 20.19 or newer.

```bash
npm install
npm run dev      # start the dev server
npm test         # run the unit tests
npm run build    # type-check and build to dist/
```

## Deployment

Every push to `main` runs the tests, builds the game and publishes `dist/` to GitHub Pages through `.github/workflows/deploy.yml`. In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.

## License

[MIT](LICENSE)

## Historical milestone

The original undergraduate project was developed in 2024. The retrospective year-end milestone was recorded in December 2026 and is not an original Git commit.
