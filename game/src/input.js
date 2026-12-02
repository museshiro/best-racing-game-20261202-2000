// Keyboard + mouse input. Arrows/WASD drive; P pauses, R restarts, M mutes,
// Enter starts from the title screen. Mouse steering is an assist: hold the
// pointer left or right of the car's screen position to steer toward it, and
// hold the mouse button to accelerate.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set(); // edge-triggered keys, consumed once per frame
  const mouse = { x: 0, y: 0, down: false, seen: false, lastMove: -1e9 };

  const KEYMAP = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    KeyP: 'pause', KeyR: 'restart', KeyM: 'mute', Enter: 'start', Space: 'start',
  };

  function onKeyDown(e) {
    const action = KEYMAP[e.code];
    if (!action) return;
    if (['up', 'down', 'left', 'right', 'start'].includes(action)) e.preventDefault();
    if (!e.repeat) pressed.add(action);
    keys.add(action);
  }
  function onKeyUp(e) {
    const action = KEYMAP[e.code];
    if (action) keys.delete(action);
  }
  function onMouseMove(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    mouse.seen = true;
    mouse.lastMove = performance.now();
  }
  function onMouseDown(e) { mouse.down = true; onMouseMove(e); }
  function onMouseUp() { mouse.down = false; }
  function onBlur() { keys.clear(); mouse.down = false; }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    mouse,
    /** True while the named driving key is held down. */
    held(action) { return keys.has(action); },
    /** -1 left, +1 right from keys, or the mouse assist when no key is held. */
    steer(now, carScreenX) {
      if (keys.has('left') && !keys.has('right')) return -1;
      if (keys.has('right') && !keys.has('left')) return 1;
      if (mouse.seen && now - mouse.lastMove < 2500 && carScreenX !== null) {
        const dx = mouse.x - carScreenX;
        if (Math.abs(dx) > 26) return Math.max(-1, Math.min(1, dx / 160));
      }
      return 0;
    },
    get throttle() { return keys.has('up') || mouse.down; },
    get brake() { return keys.has('down'); },
    /** True once when the key was pressed since the last frame; call once per frame. */
    wasPressed(action) {
      if (pressed.has(action)) { pressed.delete(action); return true; }
      return false;
    },
    endFrame() { pressed.clear(); },
  };
}
