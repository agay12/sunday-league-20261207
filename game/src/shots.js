// The screenshot scenes behind ?shot=title|play|goal|fulltime (with &seed=N). Each one plays the
// real rules forward from a fresh world with a simple autopilot steering the home side — chase the
// ball, shoot when near goal, pass when crowded — so the frame is what a real match looks like and
// the same seed always paints the same frame. The goal scene plants the ball in a scoring position
// first, so the celebration banner is reliably on screen.

import { STEP, PITCH } from './config.js';
import { EV_FULLTIME, EV_GOAL } from './world.js';
import { distance, toward } from './math.js';
import { SCREEN_FULLTIME, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SECONDS = 42;
const TITLE_SECONDS = 0.8;

/** Steer the human-controlled player toward the ball and shoot / pass when in range. */
function autopilot(world) {
  const c = world.controlled;
  const ball = world.ball;
  const dir = toward(c.x, c.y, ball.x, ball.y);
  const goalX = PITCH.x + PITCH.w;
  const goalY = PITCH.y + PITCH.h / 2 - 30; // aim inside the post, past the keeper's line
  const goalDist = distance(c.x, c.y, goalX, goalY);
  const control = {
    ax: 0, ay: 0, sprint: dir.d > 60 && c.stamina > 20,
    aimX: goalX, aimY: goalY, action: 0,
  };
  if (dir.d > 8) {
    control.ax = dir.x * 2;
    control.ay = dir.y * 2;
  }
  const canKick = distance(c.x, c.y, ball.x, ball.y) < 26;
  if (canKick) {
    if (goalDist < 360) {
      control.action = { action: 1, power: Math.min(1, goalDist / 300) };
    } else {
      // Push the ball up the pitch with a dribble-strength shot toward goal.
      control.action = { action: 1, power: 0.25 };
    }
  }
  return control;
}

/** Plant a scoring chance: one attacker on the edge of the box, ball at its feet, keeper beaten wide. */
function plantChance(world) {
  const homeFW = world.players.find((p) => p.side === 'home' && p.role === 'FW');
  const ball = world.ball;
  ball.x = PITCH.x + PITCH.w - 150;
  ball.y = PITCH.y + PITCH.h / 2 + 36;
  ball.vx = 0; ball.vy = 0; ball.vz = 0; ball.z = 0;
  homeFW.x = ball.x - 12;
  homeFW.y = ball.y;
  world.controlled = homeFW;
  world.phase = 'play';
}

/**
 * Set `world` to the named scene and return the screen to draw. Any unknown name falls back to
 * the title scene.
 */
export function stageShot(name, world) {
  world.restart();
  if (name === 'play') {
    const steps = Math.floor(PLAY_SECONDS / STEP);
    for (let i = 0; i < steps; i += 1) {
      if (world.phase !== 'play' && world.phase !== 'goal' && world.phase !== 'kickoff') break;
      world.step(STEP, autopilot(world));
    }
    return SCREEN_PLAY;
  }
  if (name === 'goal') {
    plantChance(world);
    // Run until the shot goes in (or a while, then leave whatever happened).
    for (let i = 0; i < 900; i += 1) {
      const ev = world.step(STEP, autopilot(world));
      if (ev === EV_GOAL) break; // the celebration banner is up
      if (world.phase === 'goal') break;
    }
    return SCREEN_PLAY;
  }
  if (name === 'fulltime') {
    // Play the whole match out under the autopilot, then step over the whistle so the result
    // screen shows with whatever the game really produced.
    world.phase = 'play';
    for (let i = 0; i < 9000; i += 1) {
      const ev = world.step(STEP, autopilot(world));
      if (ev === EV_FULLTIME) break;
    }
    return SCREEN_FULLTIME;
  }
  // title
  const steps = Math.floor(TITLE_SECONDS / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP, autopilot(world));
  return SCREEN_TITLE;
}
