// Boot and the one loop for SUNDAY LEAGUE '26: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the renderer paints what
// is there. Screens: title -> play (kickoff, goals, clock) -> full time -> ENTER restarts.
//
// ?seed=N fixes the match. ?shot=title|play|goal|fulltime (with &seed=N) stages that scene instead
// of running the loop, paints it twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EV_FULLTIME } from './world.js';
import { createInput, ACTION_KICK, ACTION_PASS } from './input.js';
import { createRenderer, SCREEN_FULLTIME, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed, createRandom(seed));
const renderer = createRenderer(canvas);

function readRecord() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveRecord(world) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify({
      home: world.score.home,
      away: world.score.away,
      seed: world.seed,
    }));
  } catch {
    // Storage can be off (private windows): the result then lasts this visit only.
  }
}

/** The ?shot= staged scene: run it deterministically, paint twice, flag ready for the capture. */
function runShot(name) {
  const screen = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

/** The live game: title until ENTER, then the match, full time waits for ENTER and restarts. */
function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function onEnter(e) {
    if (e.code !== 'Enter') return;
    if (screen === SCREEN_TITLE) {
      screen = SCREEN_PLAY;
      announce('Kick off');
    } else if (screen === SCREEN_FULLTIME) {
      saveRecord(world);
      world.restart();
      screen = SCREEN_PLAY;
      announce('Rematch — kick off');
    }
  }
  window.addEventListener('keydown', onEnter);

  function announce(text) {
    status.textContent = text;
  }

  function frame(now) {
    let dt = (now - last) / 1000;
    last = now;
    if (dt > MAX_FRAME) dt = MAX_FRAME;
    accumulator += dt;

    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        accumulator -= STEP;
        const action = input.consumeAction(STEP);
        const ev = world.step(STEP, {
          ax: input.axes().x,
          ay: input.axes().y,
          sprint: input.sprinting,
          aimX: input.aimX,
          aimY: input.aimY,
          action,
        });
        world.charge = input.charge;
        if (ev === EV_FULLTIME) saveRecord(world);
      }
    }

    renderer.draw(world, screen);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
