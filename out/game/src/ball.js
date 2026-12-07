// The ball: position (x, y) plus a height z for lofted shots, velocity, and simple physics —
// grass friction, bounce off the surround walls, through the goal mouths, and a vertical
// arc (gravity, one bounce) so shots visibly rise and drop.

import { BALL, PITCH, GOAL, STEP } from './config.js';

export function createBall() {
  return {
    x: PITCH.x + PITCH.w / 2,
    y: PITCH.y + PITCH.h / 2,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spin: 0,          // visual rotation
    lastKicker: -1,   // index of the player who last touched it (-1 none)
    inNet: 0,         // seconds spent in the net after a goal (visual)
    netSide: 0,       // -1 left net, +1 right net
  };
}

export function resetBallToCentre(ball) {
  ball.x = PITCH.x + PITCH.w / 2;
  ball.y = PITCH.y + PITCH.h / 2;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.inNet = 0;
  ball.netSide = 0;
}

/**
 * Advance the ball one fixed step. Returns 'goalLeft' or 'goalRight' when the ball fully crosses
 * a goal line inside the mouth (a goal), else null. The surround walls bounce it back except at
 * the mouths, where it passes through into the net.
 */
export function stepBall(ball) {
  ball.x += ball.vx * STEP;
  ball.y += ball.vy * STEP;

  // Vertical: gravity pulls a lofted ball down; it bounces and rolls.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= BALL.gravity * STEP;
    ball.z += ball.vz * STEP;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 60 ? Math.abs(ball.vz) * BALL.bounce : 0;
    }
  }

  // Ground friction only when rolling.
  if (ball.z <= 0.5) {
    const f = Math.pow(BALL.friction, STEP * 60);
    ball.vx *= f;
    ball.vy *= f;
  }
  ball.spin += Math.hypot(ball.vx, ball.vy) * STEP * 0.04;

  const cy = PITCH.y + PITCH.h / 2;
  const top = cy - GOAL.half;
  const bottom = cy + GOAL.half;
  const inMouthBand = ball.y > top && ball.y < bottom && ball.z <= GOAL.crossbarZ;

  // Goal lines: the ball crosses into the net (a goal) or bounces off the touchline.
  if (ball.x - BALL.radius <= PITCH.x) {
    if (inMouthBand) {
      if (ball.x < PITCH.x - 6) return 'goalAway'; // fully into the LEFT net: the away side scored
      // entering the mouth: let it pass through, damp slightly
      ball.vx *= 0.9;
    } else {
      ball.x = PITCH.x + BALL.radius;
      ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
    }
  }
  if (ball.x + BALL.radius >= PITCH.x + PITCH.w) {
    if (inMouthBand) {
      if (ball.x > PITCH.x + PITCH.w + 6) return 'goalHome'; // fully into the RIGHT net: the home side scored
      ball.vx *= 0.9;
    } else {
      ball.x = PITCH.x + PITCH.w - BALL.radius;
      ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
    }
  }

  // Back of the net stops the ball.
  if (inMouthBand) {
    if (ball.x < PITCH.x - GOAL.depth + BALL.radius) { ball.x = PITCH.x - GOAL.depth + BALL.radius; ball.vx = Math.abs(ball.vx) * 0.3; }
    if (ball.x > PITCH.x + PITCH.w + GOAL.depth - BALL.radius) { ball.x = PITCH.x + PITCH.w + GOAL.depth - BALL.radius; ball.vx = -Math.abs(ball.vx) * 0.3; }
    if (ball.y < top + BALL.radius) { ball.y = top + BALL.radius; ball.vy = Math.abs(ball.vy) * 0.3; }
    if (ball.y > bottom - BALL.radius) { ball.y = bottom - BALL.radius; ball.vy = -Math.abs(ball.vy) * 0.3; }
    return null;
  }

  // Side touchlines (goal lines handled above): bounce back into play.
  if (ball.y - BALL.radius <= PITCH.y) {
    ball.y = PITCH.y + BALL.radius;
    ball.vy = Math.abs(ball.vy) * BALL.wallBounce;
  }
  if (ball.y + BALL.radius >= PITCH.y + PITCH.h) {
    ball.y = PITCH.y + PITCH.h - BALL.radius;
    ball.vy = -Math.abs(ball.vy) * BALL.wallBounce;
  }
  return null;
}

/** Is the ball within the goal frame area (inside the net) at all? */
export function ballInNetArea(ball) {
  const cy = PITCH.y + PITCH.h / 2;
  return ball.x < PITCH.x - 4 || ball.x > PITCH.x + PITCH.w + 4;
}
