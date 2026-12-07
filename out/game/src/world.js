// The match itself: two squads, a clock that runs 90 game-minutes in 120 real seconds, kickoff,
// goals with a celebration pause, and full time with a result and restart. One object owns the
// whole state so the loop, the AI and the screenshot stager all speak the same shape.
//
// step(dt, control) advances one fixed step. `control` is the same shape whether it comes from the
// keyboard (input.js) or the autopilot (shots.js): { ax, ay, sprint, aimX, aimY, action }.

import { MATCH, PITCH, GOAL, STEP, TEAM, PLAYER, BALL } from './config.js';
import { createBall, stepBall } from './ball.js';
import { createTeams, stepPlayer } from './player.js';
import { stepAI } from './ai.js';
import { canKick, doShot, doPass, bestPassTarget } from './actions.js';
import { distance, clamp, toward } from './math.js';

export const PHASE_KICKOFF = 'kickoff';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_FULLTIME = 'fulltime';

export const EV_NONE = 0;
export const EV_GOAL = 1;
export const EV_FULLTIME = 2;

/** Which side is the controlled player on and who is it? Home outfield nearest the ball. */
function pickControlled(players, ball, current) {
  let best = current;
  let bestD = Infinity;
  for (const p of players) {
    if (p.side !== 'home' || p.role === 'GK') continue;
    if (p === current && distance(p.x, p.y, ball.x, ball.y) < 90) return p; // sticky while close
    const d = distance(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}

/** Place both squads in their kickoff shape, mirrored on their own half. */
function lineupKickoff(players) {
  const cx = PITCH.x + PITCH.w / 2;
  const cy = PITCH.y + PITCH.h / 2;
  for (const p of players) {
    const own = p.side === 'home';
    const i = p.index % TEAM.size;
    const slot = TEAM.formation[i];
    const frac = own ? slot.x * 0.5 + 0.03 : 1 - (slot.x * 0.5 + 0.03); // keep everyone on its half
    p.x = own ? PITCH.x + frac * PITCH.w : PITCH.x + frac * PITCH.w;
    p.y = PITCH.y + slot.y * PITCH.h;
    if (p.role === 'FW') { // the kickoff striker stands over the centre spot
      p.x = own ? cx - 26 : cx + 26;
      p.y = cy;
    }
    p.vx = 0; p.vy = 0;
    p.facing = own ? 1 : -1;
    p.kickCooldown = 0;
  }
}

export function createWorld(seed, rand = Math.random) {
  const players = createTeams();
  const ball = createBall();
  const world = {
    seed,
    rand,
    players,
    ball,
    phase: PHASE_KICKOFF,
    phaseTimer: MATCH.kickoffFreeze,
    clockSeconds: 0,          // real seconds elapsed
    score: { home: 0, away: 0 },
    scorers: [],              // { side, minute, who }
    controlled: players.find((p) => p.side === 'home' && p.role === 'FW'),
    charge: 0,
    lastGoal: null,           // { side, who, minute } shown during celebration
    flashTimer: 0,
    result: null,             // set at full time: 'home' | 'away' | 'draw'
    matchMinute() {
      return Math.min(90, Math.floor((this.clockSeconds / MATCH.realSeconds) * MATCH.gameMinutes));
    },
    restart() {
      this.score.home = 0;
      this.score.away = 0;
      this.scorers.length = 0;
      this.clockSeconds = 0;
      this.lastGoal = null;
      this.result = null;
      this.phase = PHASE_KICKOFF;
      this.phaseTimer = MATCH.kickoffFreeze;
      lineupKickoff(this.players);
      this.ball.x = PITCH.x + PITCH.w / 2;
      this.ball.y = PITCH.y + PITCH.h / 2;
      this.ball.z = 0; this.ball.vx = 0; this.ball.vy = 0; this.ball.vz = 0;
      this.ball.lastKicker = -1;
    },
    step,
  };
  lineupKickoff(players);
  return world;
}

/**
 * Advance one fixed step. Returns EV_GOAL when a goal is scored this step, EV_FULLTIME at the
 * whistle, else EV_NONE.
 */
function step(dt, control) {
  const w = this;
  let event = EV_NONE;

  if (w.phase === PHASE_FULLTIME) {
    // Everyone jogs back to shape behind the result screen.
    return EV_NONE;
  }

  if (w.phase === PHASE_KICKOFF || w.phase === PHASE_GOAL) {
    w.phaseTimer -= dt;
    for (const p of w.players) stepPlayer(p, 0, 0, false, dt);
    if (w.phaseTimer <= 0) {
      if (w.phase === PHASE_GOAL) {
        lineupKickoff(w.players);
        w.ball.x = PITCH.x + PITCH.w / 2;
        w.ball.y = PITCH.y + PITCH.h / 2;
        w.ball.z = 0; w.ball.vx = 0; w.ball.vy = 0; w.ball.vz = 0;
        w.ball.lastKicker = -1;
      }
      w.phase = PHASE_PLAY;
    }
    return EV_NONE;
  }

  // ---- play ----
  w.clockSeconds += dt;
  if (w.clockSeconds >= MATCH.realSeconds) {
    w.clockSeconds = MATCH.realSeconds;
    w.phase = PHASE_FULLTIME;
    w.result = w.score.home > w.score.away ? 'home' : w.score.away > w.score.home ? 'away' : 'draw';
    return EV_FULLTIME;
  }

  w.controlled = pickControlled(w.players, w.ball, w.controlled);
  stepAI(w.players, w.ball, dt, w.controlled, w.rand);

  // The controlled player follows the stick.
  const wantVx = (control.ax ?? 0) * PLAYER.sprintSpeed;
  const wantVy = (control.ay ?? 0) * PLAYER.sprintSpeed;
  stepPlayer(w.controlled, wantVx, wantVy, !!control.sprint, dt);
  for (const p of w.players) {
    if (p === w.controlled) continue;
    stepPlayer(p, p.__wantX ?? 0, p.__wantY ?? 0, !!p.__sprint, dt);
  }

  // The human's kick: charge a shot (it rises with power) or play a pass toward the cursor.
  if (control.action && control.action.action === 1) {
    const c = w.controlled;
    if (canKick(c, w.ball)) {
      doShot(c, w.ball, control.aimX ?? PITCH.x + PITCH.w, control.aimY ?? PITCH.y + PITCH.h / 2, control.action.power);
      w.flashTimer = 0.18;
    }
  } else if (control.action && control.action.action === 2) {
    const c = w.controlled;
    if (canKick(c, w.ball)) {
      const opponents = w.players.filter((p) => p.side !== c.side);
      const mate = bestPassTarget(c, w.ball, w.players.filter((p) => p.side === c.side && p !== c), opponents);
      const tx = mate ? mate.x + mate.vx * 0.35 : control.aimX ?? c.x + 100;
      const ty = mate ? mate.y + mate.vy * 0.35 : control.aimY ?? c.y;
      doPass(c, w.ball, tx, ty);
    }
  }

  event = stepBall(w.ball);
  if (event === 'goalHome' || event === 'goalAway') {
    const side = event === 'goalHome' ? 'home' : 'away';
    w.score[side] += 1;
    const scorer = w.players.find((p) => p.index === w.ball.lastKicker);
    w.lastGoal = { side, who: scorer ? scorer.number : 0, minute: w.matchMinute() };
    w.scorers.push(w.lastGoal);
    w.phase = PHASE_GOAL;
    w.phaseTimer = MATCH.goalCelebration;
    w.flashTimer = MATCH.goalCelebration;
    return EV_GOAL;
  }
  return event === 'goalHome' || event === 'goalAway' ? EV_GOAL : EV_NONE;
}
