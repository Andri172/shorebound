// input.js — keyboard state for the game: which keys are held (for movement)
// and which were pressed this frame (for one-shot actions like gathering,
// eating and building). The main loop polls it; nothing else touches the DOM.

export class Input {
  constructor() {
    this.held = new Set();
    this.pressed = new Set();
    this.anyKey = false;
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) { this.pressed.add(e.code); this.anyKey = true; }
      this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => { this.held.delete(e.code); });
    window.addEventListener('blur', () => { this.held.clear(); });
  }

  /** Call at the end of each frame so a press reads once. */
  endFrame() { this.pressed.clear(); this.anyKey = false; }

  down(...codes) { return codes.some((c) => this.held.has(c)); }
  hit(...codes) { return codes.some((c) => this.pressed.has(c)); }

  /** Movement as a normalised x/y pair from WASD or the arrow keys. */
  axis() {
    let x = 0, y = 0;
    if (this.down('KeyA', 'ArrowLeft')) x -= 1;
    if (this.down('KeyD', 'ArrowRight')) x += 1;
    if (this.down('KeyW', 'ArrowUp')) y -= 1;
    if (this.down('KeyS', 'ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  }
}
