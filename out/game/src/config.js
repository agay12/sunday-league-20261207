// Every tuning number and colour of SUNDAY LEAGUE '26 in one place. The pitch is a fixed
// 1280x720 logical area the renderer scales to the window, so no rule below depends on screen size.
// The match compresses a 90-minute game into 120 real seconds (1 real second = 45 game seconds).

export const FIELD = { width: 1280, height: 720 };
// The pitch rectangle inside the screen (grass; everything else is surround).
export const PITCH = { x: 90, y: 40, w: 1100, h: 640 };
// Goal mouths sit on the left and right touchlines, centred vertically.
export const GOAL = { depth: 34, half: 62, crossbarZ: 26 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A match is 90 game-minutes over 120 real seconds; the clock then stops for full time. */
export const MATCH = { gameMinutes: 90, realSeconds: 120, goalCelebration: 2.4, kickoffFreeze: 1.0 };

export const BALL = {
  radius: 7,
  friction: 0.985,          // per-step velocity multiplier on grass
  wallBounce: 0.62,
  kickBase: 380,            // shot speed at the shortest tap
  kickPerPower: 520,        // extra speed per unit of charge (0..1)
  passSpeed: 430,
  gravity: 340,             // pulls a lofted ball back to the ground (z units/s^2)
  bounce: 0.55,
  dribbleSpeed: 250,        // how fast the ball is nudged ahead of a dribbler
};

export const PLAYER = {
  radius: 11,
  speed: 172,               // px/s at full stamina, jog
  sprintSpeed: 258,
  staminaDrain: 22,         // stamina units/s while sprinting (stamina is 0..100)
  staminaRegen: 9,
  kickRange: 24,            // how close the ball must be to kick it
};

/** Squads: 5 a side (1 keeper + 4 outfield). Formation slots are fractions of the pitch. */
export const TEAM = {
  size: 5,
  // Home attacks right; slots given for the left half, mirrored for away. x is fraction of pitch
  // width from own goal, y fraction of pitch height.
  formation: [
    { role: 'GK', x: 0.04, y: 0.50 },
    { role: 'DF', x: 0.24, y: 0.30 },
    { role: 'DF', x: 0.24, y: 0.70 },
    { role: 'MF', x: 0.45, y: 0.50 },
    { role: 'FW', x: 0.66, y: 0.50 },
  ],
  pressSpeed: 1.0,          // AI sprint willingness when chasing
};

export const PALETTE = {
  surround: '#12271a',
  grassA: '#2e7d3f',
  grassB: '#2a7339',
  line: '#e8f2e9',
  goalFrame: '#f4f6f8',
  goalNet: 'rgba(240,244,248,0.35)',
  home: '#e5534b',
  homeDark: '#a33a34',
  away: '#3d7bdc',
  awayDark: '#2a56a0',
  ball: '#f5f5f0',
  panel: '#1b2a20',
  text: '#eef1f5',
  muted: '#9fb3a5',
  accent: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the last result is kept between visits (this browser only). */
export const BEST_KEY = 'sunday-league.record';
