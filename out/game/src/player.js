// A player on the pitch: position, velocity, stamina, team, and the role from the formation.
// The keeper is just a player with role 'GK' whose AI (see ai.js) stays near its goal.
// The human controls one player (the one nearest the ball on the home side); AI steers the rest.

import { PLAYER, TEAM, PITCH } from './config.js';
import { clamp, toward } from './math.js';

export const ROLE_GK = 'GK';

/** Build one player. `side` is 'home' (attacks right) or 'away' (attacks left). */
function makePlayer(side, slot, index) {
  const mirrored = side === 'home' ? 1 : -1;
  const baseX = side === 'home'
    ? PITCH.x + slot.x * PITCH.w
    : PITCH.x + (1 - slot.x) * PITCH.w;
  return {
    side,                 // 'home' | 'away'
    role: slot.role,
    index,
    x: baseX,
    y: PITCH.y + slot.y * PITCH.h,
    vx: 0,
    vy: 0,
    facing: side === 'home' ? 1 : -1,   // -1 left, 1 right (where it runs / kicks toward)
    stamina: 100,
    sprinting: false,
    kickCooldown: 0,      // seconds until it may touch the ball again
    number: slot.role === 'GK' ? 1 : index + 2,
  };
}

/** The two squads, in kickoff positions. */
export function createTeams() {
  const players = [];
  for (const side of ['home', 'away']) {
    TEAM.formation.forEach((slot, i) => players.push(makePlayer(side, slot, players.length)));
  }
  return players;
}

/**
 * Move `player` toward the target velocity (vx, vy) with an acceleration feel, spend or regain
 * stamina while sprinting, and keep every player inside the pitch surround.
 */
export function stepPlayer(player, wantVx, wantVy, sprint, dt) {
  const max = sprint && player.stamina > 1 ? PLAYER.sprintSpeed : PLAYER.speed;
  const len = Math.hypot(wantVx, wantVy);
  let vx = wantVx, vy = wantVy;
  if (len > max) { vx = (wantVx / len) * max; vy = (wantVy / len) * max; }
  const accel = 8;
  player.vx += (vx - player.vx) * Math.min(1, accel * dt);
  player.vy += (vy - player.vy) * Math.min(1, accel * dt);
  player.x = clamp(player.x + player.vx * dt, PITCH.x + 4, PITCH.x + PITCH.w - 4);
  player.y = clamp(player.y + player.vy * dt, PITCH.y + 4, PITCH.y + PITCH.h - 4);
  if (Math.abs(player.vx) > 20) player.facing = player.vx > 0 ? 1 : -1;

  player.sprinting = sprint && len > 20;
  if (player.sprinting) {
    player.stamina = clamp(player.stamina - PLAYER.staminaDrain * dt, 0, 100);
  } else {
    player.stamina = clamp(player.stamina + PLAYER.staminaRegen * dt, 0, 100);
  }
  if (player.kickCooldown > 0) player.kickCooldown -= dt;
}

/** Speed scale 0.55..1 from stamina: a tired player is visibly slower. */
export function staminaSpeedScale(player) {
  const t = clamp(player.stamina / 100, 0, 1);
  return 0.55 + 0.45 * t;
}

/** Player's own goal x (the line it defends). */
export function ownGoalX(player) {
  return player.side === 'home' ? PITCH.x : PITCH.x + PITCH.w;
}

/** Player's attacking goal x (the line it shoots at). */
export function targetGoalX(player) {
  return player.side === 'home' ? PITCH.x + PITCH.w : PITCH.x;
}
