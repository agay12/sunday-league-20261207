// Ball actions shared by the human player and the AI: a driven shot (which rises with power),
// a ground pass to a teammate, and the small nudges that make up dribbling. Everything here
// checks the kicker's kick range and cooldown, so no one kicks from a distance or every frame.

import { BALL, PLAYER, PITCH, GOAL } from './config.js';
import { toward, distance } from './math.js';

/** Can `player` touch the ball right now? */
export function canKick(player, ball) {
  return player.kickCooldown <= 0
    && distance(player.x, player.y, ball.x, ball.y) <= PLAYER.radius + BALL.radius + PLAYER.kickRange;
}

/**
 * A shot toward (tx, ty). Power 0..1 sets speed and how much it lifts: a full-power shot arcs
 * above a sliding defender, a soft one stays on the ground.
 */
export function doShot(player, ball, tx, ty, power) {
  if (!canKick(player, ball)) return false;
  const dir = toward(ball.x, ball.y, tx, ty);
  const speed = BALL.kickBase + BALL.kickPerPower * power;
  ball.vx = dir.x * speed;
  ball.vy = dir.y * speed;
  ball.vz = 40 + 240 * power;      // the rise: harder shots climb higher
  ball.z = Math.max(ball.z, 1);
  ball.lastKicker = player.index;
  player.kickCooldown = 0.45;
  return true;
}

/** A ground pass toward (tx, ty): quick, flat, slightly slower than a shot. */
export function doPass(player, ball, tx, ty) {
  if (!canKick(player, ball)) return false;
  const dir = toward(ball.x, ball.y, tx, ty);
  ball.vx = dir.x * BALL.passSpeed;
  ball.vy = dir.y * BALL.passSpeed;
  ball.vz = 0;
  ball.z = 0;
  ball.lastKicker = player.index;
  player.kickCooldown = 0.35;
  return true;
}

/** Dribble nudge: push the ball a short distance ahead in the running direction. */
export function doDribble(player, ball, dx, dy) {
  if (!canKick(player, ball)) return false;
  const len = Math.hypot(dx, dy) || 1;
  const speed = BALL.dribbleSpeed;
  ball.vx = (dx / len) * speed;
  ball.vy = (dy / len) * speed;
  ball.vz = 0;
  ball.z = 0;
  ball.lastKicker = player.index;
  player.kickCooldown = 0.28;
  return true;
}

/** Score how open a shot from (x, y) at the target goal is: nearer defenders in the lane block it. */
export function shotOpenness(x, y, goalX, opponents) {
  const cy = PITCH.y + PITCH.h / 2;
  const dir = toward(x, y, goalX, cy);
  let block = 0;
  for (const opp of opponents) {
    const rx = opp.x - x;
    const ry = opp.y - y;
    const along = rx * dir.x + ry * dir.y;
    if (along <= 0 || along > Math.abs(goalX - x)) continue;
    const aside = Math.abs(rx * -dir.y + ry * dir.x);
    if (aside < 26) block += 1;
  }
  return 1 / (1 + block);
}

/** Best pass target: a teammate ahead of the passer whose lane is clear of opponents. */
export function bestPassTarget(player, ball, teammates, opponents) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammates) {
    if (mate === player || mate.role === 'GK') continue;
    const dir = toward(ball.x, ball.y, mate.x, mate.y);
    let blocked = 0;
    for (const opp of opponents) {
      const rx = opp.x - ball.x;
      const ry = opp.y - ball.y;
      const along = rx * dir.x + ry * dir.y;
      if (along <= 0) continue;
      const aside = Math.abs(rx * -dir.y + ry * dir.x);
      if (aside < 22) blocked += 1;
    }
    // Prefer teammates ahead toward the attacking goal and in space.
    const progress = (mate.x - player.x) * (player.side === 'home' ? 1 : -1);
    const score = progress * 1.2 - blocked * 260 - dir.d * 0.15;
    if (blocked === 0 && score > bestScore) { bestScore = score; best = mate; }
  }
  return best;
}
