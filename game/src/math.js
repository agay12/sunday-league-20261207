// Small vector and geometry helpers shared by the ball, players and AI.

export function length(x, y) { return Math.hypot(x, y); }

export function distance(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }

export function clamp(value, min, max) { return value < min ? min : value > max ? max : value; }

export function lerp(a, b, t) { return a + (b - a) * t; }

/** Unit vector from (ax, ay) toward (bx, by), plus the distance. */
export function toward(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const d = Math.hypot(dx, dy) || 1;
  return { x: dx / d, y: dy / d, d };
}

/** Move `value` toward `target` by at most `maxDelta`. */
export function approach(value, target, maxDelta) {
  if (value < target) return Math.min(value + maxDelta, target);
  return Math.max(value - maxDelta, target);
}

/** Is point (x, y) inside rect {x, y, w, h}? */
export function inRect(x, y, r) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }
