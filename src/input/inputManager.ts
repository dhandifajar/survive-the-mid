import type { VehicleCommand } from '../simulation/types';
import { TouchControls } from './touchControls';

const TRACKED_CODES = new Set<string>([
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowLeft',
  'ArrowDown',
  'ArrowRight',
  'Space',
]);

const PREVENT_DEFAULT_CODES = new Set<string>([
  'ArrowUp',
  'ArrowLeft',
  'ArrowDown',
  'ArrowRight',
  'Space',
]);

export class InputManager {
  private readonly commands: VehicleCommand[];
  private readonly keys = new Set<string>();
  private readonly touchControls: TouchControls;
  private readonly onKeyDownBound: (event: KeyboardEvent) => void;
  private readonly onKeyUpBound: (event: KeyboardEvent) => void;
  private readonly onBlurBound: () => void;

  constructor(vehicleIds: readonly string[], container: HTMLElement) {
    this.commands = vehicleIds.map((vehicleId) => ({
      vehicleId,
      moveX: 0,
      moveZ: 0,
      aimX: 0,
      aimZ: -1,
      firing: false,
      boost: false,
      reload: false,
      autoMode: false,
    }));

    this.touchControls = new TouchControls(container);

    this.onKeyDownBound = (event) => {
      if (PREVENT_DEFAULT_CODES.has(event.code)) {
        event.preventDefault();
      }
      if (TRACKED_CODES.has(event.code)) {
        this.keys.add(event.code);
      }
    };

    this.onKeyUpBound = (event) => {
      this.keys.delete(event.code);
    };

    this.onBlurBound = () => {
      this.keys.clear();
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('blur', this.onBlurBound);
  }

  public update(cameraYaw = 0): void {
    const cmd = this.commands[0];
    if (!cmd) {
      return;
    }

    let kbX = 0;
    let kbZ = 0;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kbX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kbX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) kbZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) kbZ += 1;

    if (kbX !== 0 || kbZ !== 0) {
      const len = Math.hypot(kbX, kbZ);
      kbX /= len;
      kbZ /= len;
    }

    const touchX = this.touchControls.moveX;
    const touchZ = this.touchControls.moveZ;

    const inX = touchX !== 0 || touchZ !== 0 ? touchX : kbX;
    const inZ = touchX !== 0 || touchZ !== 0 ? touchZ : kbZ;

    if (cameraYaw === 0 || (inX === 0 && inZ === 0)) {
      cmd.moveX = inX;
      cmd.moveZ = inZ;
    } else {
      const cosYaw = Math.cos(cameraYaw);
      const sinYaw = Math.sin(cameraYaw);
      cmd.moveX = inX * cosYaw + inZ * sinYaw;
      cmd.moveZ = -inX * sinYaw + inZ * cosYaw;
    }

    cmd.boost = this.keys.has('Space') || this.touchControls.boostPressed;
  }

  public syncBoostFeedback(isBoosting: boolean, cooldownRatio: number): void {
    this.touchControls.setBoostState(isBoosting, cooldownRatio);
  }

  public getCommands(): readonly VehicleCommand[] {
    return this.commands;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.touchControls.dispose();
  }
}
