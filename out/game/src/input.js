// Keyboard and mouse: WASD or arrows to run, Shift to sprint (costs stamina), left mouse button
// or Space held to charge a shot that rises with power, released toward the cursor; E or the
// right button plays a first-time pass toward the best open teammate near the cursor.

export const ACTION_KICK = 1;
export const ACTION_PASS = 2;

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 640, y: 360, down: false, fired: false, pass: false };
  let charge = 0;

  function keyOf(e) {
    switch (e.code) {
      case 'KeyW': case 'ArrowUp': return 'up';
      case 'KeyS': case 'ArrowDown': return 'down';
      case 'KeyA': case 'ArrowLeft': return 'left';
      case 'KeyD': case 'ArrowRight': return 'right';
      case 'ShiftLeft': case 'ShiftRight': return 'sprint';
      case 'Space': return 'kick';
      case 'KeyE': return 'pass';
      default: return null;
    }
  }

  window.addEventListener('keydown', (e) => {
    const k = keyOf(e);
    if (k) { keys.add(k); e.preventDefault(); }
  });
  window.addEventListener('keyup', (e) => {
    const k = keyOf(e);
    if (k) keys.delete(k);
  });

  function toCanvas(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((e.clientY - rect.top) / rect.height) * canvas.height;
  }
  canvas.addEventListener('mousemove', toCanvas);
  canvas.addEventListener('mousedown', (e) => {
    toCanvas(e);
    if (e.button === 0) { mouse.down = true; mouse.fired = false; }
    if (e.button === 2) mouse.pass = true;
    e.preventDefault();
  });
  window.addEventListener('mouseup', (e) => {
    if (e.button === 0) { mouse.down = false; mouse.fired = true; }
    if (e.button === 2) mouse.pass = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    /** Movement axes -1..1 from the keys. */
    axes() {
      return {
        x: (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0),
        y: (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0),
      };
    },
    get sprinting() { return keys.has('sprint'); },
    /** Cursor position in logical game coordinates. */
    get aimX() { return mouse.x; },
    get aimY() { return mouse.y; },
    /** Charge 0..1 while the kick button is held; resets after a release is consumed. */
    get charge() { return charge; },
    /** Consume one frame of intent: returns ACTION_KICK on release, ACTION_PASS when pass pressed. */
    consumeAction(dt) {
      if (keys.has('kick') || mouse.down) {
        charge = Math.min(1, charge + dt / 0.8);
        return 0;
      }
      if (charge > 0) {
        const power = charge;
        charge = 0;
        return { action: ACTION_KICK, power };
      }
      if (keys.has('pass') || mouse.pass) {
        keys.delete('pass');
        mouse.pass = false;
        return { action: ACTION_PASS, power: 0 };
      }
      return 0;
    },
  };
}
