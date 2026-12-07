// All drawing, pure canvas 2D, original art: striped grass, full pitch markings, goal frames with
// netting, players as shaded kits with numbers, a ball that casts a shadow and grows with height,
// and the broadcast furniture — scoreboard, clock, stamina bar, shot power meter, kickoff /
// GOAL! / full-time overlays. Nothing here runs the rules; it only paints what the world says.

import { FIELD, PITCH, GOAL, PALETTE, FONT, MATCH, BALL } from './config.js';
import { clamp } from './math.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_FULLTIME = 'fulltime';

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;

  /** Paint one frame of `world` for the given screen. */
  function draw(world, screen) {
    const { x: px, y: py, w: pw, h: ph } = PITCH;
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);

    drawSurround();
    drawGrass();
    drawMarkings();
    drawGoals();

    if (screen !== SCREEN_TITLE) {
      drawPlayers(world);
      drawBall(world.ball);
      drawControlledMarker(world);
      drawChargeMeter(world);
      drawStaminaBar(world);
    }

    drawScoreboard(world, screen);
    if (screen === SCREEN_TITLE) drawTitle(world);
    if (world.phase === 'goal' && screen === SCREEN_PLAY) drawGoalBanner(world);
    if (world.phase === 'kickoff' && screen === SCREEN_PLAY) drawKickoffBanner(world);
    if (screen === SCREEN_FULLTIME) drawFullTime(world);
  }

  // ---- pitch ----

  function drawSurround() {
    ctx.fillStyle = PALETTE.surround;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // A simple stand crowd: two dark bands dotted with seat specks, drawn deterministically.
    ctx.fillStyle = '#0d1b12';
    ctx.fillRect(0, 0, FIELD.width, PITCH.y);
    ctx.fillRect(0, PITCH.y + PITCH.h, FIELD.width, FIELD.height - PITCH.y - PITCH.h);
    let s = 12345;
    const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let band = 0; band < 2; band += 1) {
      const y0 = band === 0 ? 4 : PITCH.y + PITCH.h + 4;
      for (let i = 0; i < 420; i += 1) {
        const x = rnd() * FIELD.width;
        const y = y0 + rnd() * (PITCH.y - 8);
        const hue = rnd();
        ctx.fillStyle = hue < 0.33 ? '#3a4d3f' : hue < 0.66 ? '#2c3d31' : '#46584a';
        ctx.fillRect(x, y, 3, 3);
      }
    }
  }

  function drawGrass() {
    const stripes = 12;
    const sw = PITCH.w / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? PALETTE.grassA : PALETTE.grassB;
      ctx.fillRect(PITCH.x + i * sw, PITCH.y, Math.ceil(sw), PITCH.h);
    }
    // Soft vignette so the pitch reads as lit from above.
    const g = ctx.createRadialGradient(PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, PITCH.h * 0.35, PITCH.x + PITCH.w / 2, PITCH.y + PITCH.h / 2, PITCH.w * 0.75);
    g.addColorStop(0, 'rgba(255,255,255,0.05)');
    g.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = g;
    ctx.fillRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
  }

  function drawMarkings() {
    ctx.strokeStyle = PALETTE.line;
    ctx.lineWidth = 3;
    ctx.strokeRect(PITCH.x, PITCH.y, PITCH.w, PITCH.h);
    // Halfway line and centre circle.
    const cx = PITCH.x + PITCH.w / 2;
    const cy = PITCH.y + PITCH.h / 2;
    ctx.beginPath();
    ctx.moveTo(cx, PITCH.y);
    ctx.lineTo(cx, PITCH.y + PITCH.h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.line;
    ctx.fill();
    // Penalty boxes, six-yard boxes and spots at both ends.
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(gx, cy - 160, dir * 150, 320);
      ctx.strokeRect(gx, cy - GOAL.half - 46, dir * 58, (GOAL.half + 46) * 2);
      ctx.beginPath();
      ctx.arc(gx + dir * 108, cy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(gx + dir * 108, cy, 72, dir === 1 ? -0.94 : Math.PI - 0.94, dir === 1 ? 0.94 : Math.PI + 0.94);
      ctx.stroke();
      // Corner arcs.
      for (const yy of [PITCH.y, PITCH.y + PITCH.h]) {
        ctx.beginPath();
        ctx.arc(gx, yy, 12, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    const cy = PITCH.y + PITCH.h / 2;
    for (const side of [0, 1]) {
      const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const dir = side === 0 ? -1 : 1; // the net lies outside the pitch
      const depth = GOAL.depth;
      // Net mesh.
      ctx.fillStyle = PALETTE.goalNet;
      ctx.fillRect(side === 0 ? gx - depth : gx, cy - GOAL.half, depth, GOAL.half * 2);
      ctx.strokeStyle = PALETTE.goalNet;
      ctx.lineWidth = 1;
      for (let i = 1; i < depth; i += 6) {
        const x = side === 0 ? gx - i : gx + i;
        ctx.beginPath(); ctx.moveTo(x, cy - GOAL.half); ctx.lineTo(x, cy + GOAL.half); ctx.stroke();
      }
      for (let j = -GOAL.half + 6; j < GOAL.half; j += 6) {
        ctx.beginPath(); ctx.moveTo(side === 0 ? gx - depth : gx, cy + j); ctx.lineTo(side === 0 ? gx : gx + depth, cy + j); ctx.stroke();
      }
      // Frame: posts and crossbar seen from above as thick white bars.
      ctx.strokeStyle = PALETTE.goalFrame;
      ctx.lineWidth = 5;
      ctx.strokeRect(side === 0 ? gx - depth : gx, cy - GOAL.half, depth, GOAL.half * 2);
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(gx, cy - GOAL.half);
      ctx.lineTo(gx, cy + GOAL.half);
      ctx.stroke();
    }
  }

  // ---- actors ----

  function drawPlayers(world) {
    // Sort by y so lower players overlap upper ones correctly.
    const sorted = [...world.players].sort((a, b) => a.y - b.y);
    for (const p of sorted) {
      const home = p.side === 'home';
      const body = p.role === 'GK' ? (home ? '#c9d64f' : '#d9a13b') : home ? PALETTE.home : PALETTE.away;
      const dark = p.role === 'GK' ? (home ? '#8d9630' : '#9c7325') : home ? PALETTE.homeDark : PALETTE.awayDark;
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(p.x + 3, p.y + 5, 11, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      // Kit: circle with a darker rim and a facing wedge.
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = dark;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(p.x + p.facing * 10, p.y);
      ctx.lineTo(p.x + p.facing * 3, p.y - 6);
      ctx.lineTo(p.x + p.facing * 3, p.y + 6);
      ctx.closePath();
      ctx.fill();
      // Number.
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 10px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.number), p.x, p.y + 0.5);
      // A tired player wears a stamina ring.
      if (p.stamina < 55) {
        ctx.strokeStyle = p.stamina < 25 ? '#e5534b' : '#f2c94c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 15, -Math.PI / 2, -Math.PI / 2 + (p.stamina / 100) * Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawBall(ball) {
    const h = clamp(ball.z, 0, 40);
    const lift = h * 0.9;
    // Shadow shrinks as the ball rises.
    ctx.fillStyle = `rgba(0,0,0,${0.35 - h * 0.005})`;
    ctx.beginPath();
    ctx.ellipse(ball.x + 2, ball.y + 3, 7 - h * 0.06, 4.5 - h * 0.04, 0, 0, Math.PI * 2);
    ctx.fill();
    const y = ball.y - lift;
    const r = BALL.radius + h * 0.045;
    ctx.fillStyle = PALETTE.ball;
    ctx.beginPath();
    ctx.arc(ball.x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c9c9c2';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Panels rotating with travel.
    ctx.fillStyle = '#2c2c28';
    for (let i = 0; i < 3; i += 1) {
      const a = ball.spin + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(ball.x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45, r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawControlledMarker(world) {
    const p = world.controlled;
    if (!p || world.phase !== 'play') return;
    const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 220);
    ctx.strokeStyle = `rgba(242,201,76,${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 19, 0, Math.PI * 2);
    ctx.stroke();
  }

  function drawChargeMeter(world) {
    if (world.charge <= 0.02) return;
    const x = PITCH.x + PITCH.w / 2 - 70;
    const y = PITCH.y + PITCH.h - 26;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, y, 140, 12);
    ctx.fillStyle = world.charge > 0.85 ? '#e5534b' : '#f2c94c';
    ctx.fillRect(x + 2, y + 2, 136 * world.charge, 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, 140, 12);
  }

  function drawStaminaBar(world) {
    const p = world.controlled;
    if (!p) return;
    const x = 24;
    const y = FIELD.height - 34;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x, y, 180, 16);
    ctx.fillStyle = p.stamina > 40 ? '#4fc37b' : p.stamina > 20 ? '#f2c94c' : '#e5534b';
    ctx.fillRect(x + 2, y + 2, 176 * (p.stamina / 100), 12);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('STAMINA', x + 6, y - 9);
  }

  // ---- broadcast furniture ----

  function drawScoreboard(world, screen) {
    const w = 330;
    const x = FIELD.width / 2 - w / 2;
    const y = 8;
    ctx.fillStyle = 'rgba(15,25,18,0.92)';
    ctx.fillRect(x, y, w, 40);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, 40);
    ctx.fillStyle = PALETTE.home;
    ctx.fillRect(x + 4, y + 4, 10, 32);
    ctx.fillStyle = PALETTE.away;
    ctx.fillRect(x + w - 14, y + 4, 10, 32);

    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(String(world.score.home), x + 22, y + 22);
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillText('HOME', x + 42, y + 22);
    ctx.textAlign = 'right';
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillText('AWAY', x + w - 42, y + 22);
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(String(world.score.away), x + w - 22, y + 22);
    ctx.textAlign = 'center';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('–', x + w / 2 - 8, y + 22);

    // The clock: 90 minutes compressed into MATCH.realSeconds.
    const gameSec = Math.min(90 * 60, Math.floor((world.clockSeconds / MATCH.realSeconds) * 90 * 60));
    const mm = String(Math.floor(gameSec / 60)).padStart(2, '0');
    const ss = String(gameSec % 60).padStart(2, '0');
    ctx.textAlign = 'center';
    ctx.fillStyle = screen === SCREEN_FULLTIME ? PALETTE.accent : PALETTE.muted;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText(screen === SCREEN_FULLTIME ? 'FULL TIME' : `${mm}:${ss}`, x + w / 2 - 8, y + 32);
    ctx.textAlign = 'left';
  }

  function drawTitle(world) {
    const cx = FIELD.width / 2;
    ctx.fillStyle = 'rgba(10,16,12,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 58px ${FONT}`;
    ctx.fillText("SUNDAY LEAGUE '26", cx, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `16px ${FONT}`;
    ctx.fillText('Five a side. One long afternoon. Press ENTER to kick off.', cx, 300);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    const lines = [
      'WASD / arrows  run      SHIFT  sprint (burns stamina)',
      'Hold CLICK / SPACE  charge a shot — release toward the cursor',
      'E / right-click  pass to the open teammate',
    ];
    lines.forEach((t, i) => ctx.fillText(t, cx, 360 + i * 24));
  }

  function drawGoalBanner(world) {
    const g = world.lastGoal;
    if (!g) return;
    const cx = FIELD.width / 2;
    ctx.fillStyle = 'rgba(10,16,12,0.45)';
    ctx.fillRect(0, FIELD.height / 2 - 70, FIELD.width, 140);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 72px ${FONT}`;
    ctx.fillText('GOAL!', cx, FIELD.height / 2 - 6);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    const side = g.side === 'home' ? 'HOME' : 'AWAY';
    ctx.fillText(`${side} — No. ${g.who} — ${g.minute}'`, cx, FIELD.height / 2 + 40);
  }

  function drawKickoffBanner(world) {
    const cx = FIELD.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,16,12,0.5)';
    ctx.fillRect(cx - 130, 70, 260, 44);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('KICK OFF', cx, 98);
  }

  function drawFullTime(world) {
    const cx = FIELD.width / 2;
    ctx.fillStyle = 'rgba(10,16,12,0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.accent;
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText('FULL TIME', cx, 240);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText(`${world.score.home} – ${world.score.away}`, cx, 300);
    const verdict = world.result === 'home' ? 'The home dressing room is bouncing.'
      : world.result === 'away' ? 'The away end sings all the way home.'
      : 'Honours even. The tea is still on.';
    ctx.font = `18px ${FONT}`;
    ctx.fillText(verdict, cx, 345);
    ctx.fillStyle = PALETTE.muted;
    if (world.scorers.length > 0) {
      ctx.font = `14px ${FONT}`;
      const list = world.scorers.map((s) => `No.${s.who} ${s.minute}'`).join('   ');
      ctx.fillText(`Scorers: ${list}`, cx, 385);
    }
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('Press ENTER for the rematch.', cx, 430);
  }

  return { draw };
}
