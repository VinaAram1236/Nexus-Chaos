import type { PlayerInput } from '@nexus-chaos/shared';

export class InputManager {
  private keys = new Set<string>();
  private mouseDown = false;
  private aimYaw = 0;

  constructor(canvas: HTMLCanvasElement) {
    window.addEventListener('keydown', (e) => {
      this.keys.add(e.code);
      if (e.code >= 'Digit1' && e.code <= 'Digit5') {
        const slot = Number(e.code.replace('Digit', '')) - 1;
        this.pendingCardSlot = slot;
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('mousedown', () => { this.mouseDown = true; });
    window.addEventListener('mouseup', () => { this.mouseDown = false; });
    canvas.addEventListener('mousemove', (e) => {
      const rect = canvas.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      this.aimYaw = Math.atan2(e.clientX - cx, e.clientY - cy);
    });
  }

  private pendingCardSlot: number | null = null;

  getInput(): Omit<PlayerInput, 'seq' | 'timestamp'> {
    let throttle = 0;
    let steer = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) throttle = -0.5;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer = 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer = -1;

    const cardSlot = this.pendingCardSlot;
    this.pendingCardSlot = null;

    return {
      throttle,
      steer,
      brake: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      fire: this.mouseDown || this.keys.has('Space'),
      aimYaw: this.aimYaw,
      cardSlot
    };
  }
}
