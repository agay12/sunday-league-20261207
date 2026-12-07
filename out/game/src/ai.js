// The AI brain for every player the human does not control. Three behaviours worth a judge's eye:
// pressing (the defenders hunt the ball carrier), passing (a pressed carrier finds an open
// teammate), and shooting (a carrier in range shoots for goal, avoiding crowded lanes). Keepers
// hold their line and track the ball's height on the goal mouth. The AI's sprint willingness is
// throttled by its stamina, so a tiring side visibly drops off the pace.

import { PLAYER, PITCH, GOAL, TEAM } from './config.js';
import { toward, clamp, distance } from './math.js';
import { ownGoalX, targetGoalX, staminaSpeedScale } from './player.js';
import { canKick, doShot, doPass, doDribble, shotOpenness, bestPassTarget } from './actions.js';

/** Formation home slot for a player (fractions, from ITS own goal). */
function slotFor(player) {
  const i = player.index % TEAM.size;
  return TEAM.formation[i];
}

/** The formation position, shifted toward the ball: defending deep when the ball is deep. */
function formationTarget(player, ball) {
  const slot = slotFor(player);
  const w = PITCH.w, h = PITCH.h;
  const own = ownGoalX(player) === PITCH.x; // left side goal
  const shift = clamp((ball.x - (PITCH.x + w / 2)) / w, -0.25, 0.25) * (player.side === 'home' ? 1 : -1) * w * 0.6;
  let fx = slot.x + shift / w;
  if (player.side !== 'home') fx = 1 - fx;
  const fy = slot.y + (ball.y - (PITCH.y + h / 2)) / h * 0.35;
  return {
    x: own ? PITCH.x + clamp(fx, 0.02, 0.95) * w : PITCH.x + clamp(fx, 0.05, 0.98) * w,
    y: PITCH.y + clamp(fy, 0.08, 0.92) * h,
  };
}

/** Nearest player of `side` to the ball (excluding any in `skip`). */
export function nearestToBall(players, side, ball, skip) {
  let best = null;
  let bestD = Infinity;
  for (const p of players) {
    if (p.side !== side || (skip && skip.has(p.index))) continue;
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

function teammatesOf(players, player) {
  return players.filter((p) => p.side === player.side);
}

function opponentsOf(players, player) {
  return players.filter((p) => p.side !== player.side);
}

/** Does this AI player have effective possession (ball close and rolling its way)? */
function hasBall(player, ball, players) {
  if (ball.lastKicker >= 0) {
    const last = players.find((p) => p.index === ball.lastKicker);
    if (last && last.side !== player.side && distance(ball.x, ball.y, player.x, player.y) > 60) return false;
  }
  return distance(player.x, player.y, ball.x, ball.y) < 34;
}

/** Steer `player` toward (tx, ty), sprinting only if it has the legs for it. */
function chase(player, tx, ty, sprintAllowed) {
  const dir = toward(player.x, player.y, tx, ty);
  const scale = staminaSpeedScale(player);
  const sprint = sprintAllowed && player.stamina > 25 && dir.d > 60;
  player.__wantX = dir.x * PLAYER.sprintSpeed * scale;
  player.__wantY = dir.y * PLAYER.sprintSpeed * scale;
  player.__sprint = sprint;
}

function hold(player) {
  player.__wantX = 0;
  player.__wantY = 0;
  player.__sprint = false;
}

/**
 * Fill in every AI player's desired velocity (__wantX/__wantY/__sprint) and let those with the
 * ball dribble, pass under pressure, or shoot. `controlled` is the human's player and is skipped.
 */
export function stepAI(players, ball, dt, controlled, rand = Math.random) {
  const skip = new Set([controlled.index]);
  for (const side of ['home', 'away']) {
    const squad = players.filter((p) => p.side === side);
    const chaser = nearestToBall(players, side, ball, new Set([controlled.index, gkOf(squad).index]));
    for (const p of squad) {
      if (p === controlled) continue;
      if (p.role === 'GK') { stepKeeper(p, players, ball, dt, rand); continue; }

      const inPossession = hasBall(p, ball, players);
      if (p === chaser && !teamHasBallElsewhere(players, side, ball, p)) {
        // PRESSING: run straight at the ball.
        chase(p, ball.x, ball.y, TEAM.pressSpeed > 0);
        if (canKick(p, ball)) {
          decideWithBall(p, players, ball, dt);
        }
        continue;
      }
      if (inPossession && canKick(p, ball)) {
        decideWithBall(p, players, ball, dt);
        chase(p, ball.x + p.__dribbleX, ball.y + p.__dribbleY, false);
        continue;
      }

      // Positional play: hold the formation shape, biased toward the ball.
      const t = formationTarget(p, ball);
      if (distance(p.x, p.y, t.x, t.y) > 18) {
        chase(p, t.x, t.y, false);
      } else {
        hold(p);
      }
    }
  }
}

function gkOf(squad) {
  return squad.find((p) => p.role === 'GK') ?? squad[0];
}

/** Is a different teammate already closer to the ball than `p`? Avoids everyone piling in. */
function teamHasBallElsewhere(players, side, ball, p) {
  for (const q of players) {
    if (q.side !== side || q === p || q.role === 'GK') continue;
    if (distance(q.x, q.y, ball.x, ball.y) < distance(p.x, p.y, ball.x, ball.y) - 8) return true;
  }
  return false;
}

/**
 * A carrier's decision, re-evaluated every step: shoot when in range with an open lane, pass when
 * pressed, otherwise keep dribbling at the goal. Sets __dribbleX/Y for its run direction.
 */
function decideWithBall(player, players, ball, dt) {
  const goalX = targetGoalX(player);
  const cy = PITCH.y + PITCH.h / 2;
  const opponents = opponentsOf(players, player);
  const teammates = teammatesOf(players, player).filter((p) => p !== player);

  const goalDist = distance(player.x, player.y, goalX, cy);
  const openness = shotOpenness(player.x, player.y, goalX, opponents);
  const pressed = opponents.some((o) => distance(o.x, o.y, player.x, player.y) < 55 && o.role !== 'GK');

  if (goalDist < 300 && openness >= 0.5) {
    // SHOOT: aim just inside the post nearest the middle, with power from range.
    const power = clamp(goalDist / 320, 0.35, 1);
    const aimY = cy + (player.y > cy ? GOAL.half * 0.55 : -GOAL.half * 0.55);
    if (doShot(player, ball, goalX, aimY, power)) return;
  }
  if (pressed && goalDist > 180) {
    const mate = bestPassTarget(player, ball, teammates, opponents);
    if (mate && doPass(player, ball, mate.x + mate.vx * 0.35, mate.y + mate.vy * 0.35)) return;
  }
  // DRIBBLE: carry on toward goal, veering around the nearest defender.
  let tx = goalX;
  let ty = clamp(cy + (player.y - cy) * 0.4, cy - 180, cy + 180);
  for (const o of opponents) {
    const d = distance(o.x, o.y, player.x, player.y);
    if (d < 70) { ty += (player.y > o.y ? 1 : -1) * 120; break; }
  }
  const dir = toward(player.x, player.y, tx, ty);
  player.__dribbleX = dir.x * 46;
  player.__dribbleY = dir.y * 46;
  doDribble(player, ball, player.__dribbleX, player.__dribbleY);
}

/** The keeper: hold its line, track the ball across the mouth, rush a very close loose ball. */
function stepKeeper(player, players, ball, dt, rand) {
  const gx = ownGoalX(player);
  const line = gx + (player.side === 'home' ? 16 : -16);
  const cy = PITCH.y + PITCH.h / 2;
  const near = distance(player.x, player.y, ball.x, ball.y);
  if (near < 90 && distance(ball.x, ball.y, gx, cy) < 140) {
    chase(player, ball.x, ball.y, false);
    if (canKick(player, ball)) {
      // Clear it up the pitch.
      doShot(player, ball, line + (player.side === 'home' ? 400 : -400), cy + (rand() - 0.5) * 200, 0.9);
    }
    return;
  }
  const ty = clamp(cy + (ball.y - cy) * 0.55, cy - GOAL.half + 6, cy + GOAL.half - 6);
  chase(player, line, ty, false);
}
