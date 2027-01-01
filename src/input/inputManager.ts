import type { Vec2, VehicleCommand } from '../simulation/types';
import { TouchControls } from './touchControls';

export type AimProjector = (
  clientX: number,
  clientY: number,
  out: Vec2,
) => boolean;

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
  private readonly onAutoModeChange?: (enabled: boolean) => void;

  private autoMode = false;
  private reloadQueued = false;
  private paused = false;
  private smoothKbX = 0;
  private smoothKbZ = 0;

  private hasMousePos = false;
  private mouseClientX = 0;
  private mouseClientY = 0;
  private mouseFiring = false;
  private hasAimWorldPoint = false;
  private readonly aimWorldPoint: Vec2 = { x: 0, z: 0 };

  private readonly onKeyDownBound: (event: KeyboardEvent) => void;
  private readonly onKeyUpBound: (event: KeyboardEvent) => void;
  private readonly onPointerMoveBound: (event: PointerEvent) => void;
  private readonly onPointerDownBound: (event: PointerEvent) => void;
  private readonly onPointerUpBound: (event: PointerEvent) => void;
  private readonly onBlurBound: () => void;

  constructor(
    vehicleIds: readonly string[],
    container: HTMLElement,
    onAutoModeChange?: (enabled: boolean) => void,
  ) {
    this.onAutoModeChange = onAutoModeChange;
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
      if (this.paused || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (PREVENT_DEFAULT_CODES.has(event.code)) {
        event.preventDefault();
      }
      if (TRACKED_CODES.has(event.code)) {
        this.keys.add(event.code);
      }
      if (event.code === 'KeyR' && !event.repeat) {
        this.reloadQueued = true;
      } else if (event.code === 'KeyT' && !event.repeat) {
        this.toggleAutoMode();
      }
    };

    this.onKeyUpBound = (event) => {
      this.keys.delete(event.code);
    };

    this.onPointerMoveBound = (event) => {
      if (event.pointerType === 'mouse') {
        this.hasMousePos = true;
        this.mouseClientX = event.clientX;
        this.mouseClientY = event.clientY;
      }
    };

    this.onPointerDownBound = (event) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) {
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        this.paused ||
        (target &&
          (target.closest('button') ||
            target.closest('#touch-controls') ||
            target.closest('#level-up-modal') ||
            target.closest('.comic-overlay')))
      ) {
        return;
      }
      this.hasMousePos = true;
      this.mouseClientX = event.clientX;
      this.mouseClientY = event.clientY;
      this.mouseFiring = true;
    };

    this.onPointerUpBound = (event) => {
      if (event.button === 0) {
        this.mouseFiring = false;
      }
    };

    this.onBlurBound = () => {
      this.keys.clear();
      this.smoothKbX = 0;
      this.smoothKbZ = 0;
      this.mouseFiring = false;
    };

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    window.addEventListener('pointermove', this.onPointerMoveBound, {
      passive: true,
    });
    window.addEventListener('pointerdown', this.onPointerDownBound);
    window.addEventListener('pointerup', this.onPointerUpBound);
    window.addEventListener('blur', this.onBlurBound);
  }

  public getAutoMode(): boolean {
    return this.autoMode;
  }

  public setLocalVehicleId(vehicleId: string): void {
    if (this.commands[0]) {
      this.commands[0].vehicleId = vehicleId;
    }
  }

  public setJoystickScale(scale: number): void {
    this.touchControls.setJoystickScale(scale);
  }

  public setPaused(paused: boolean): void {
    if (this.paused === paused) {
      return;
    }
    this.paused = paused;
    if (paused) {
      this.touchControls.resetInput();
      this.keys.clear();
      this.smoothKbX = 0;
      this.smoothKbZ = 0;
      this.mouseFiring = false;
      this.reloadQueued = false;
      for (let i = 0; i < this.commands.length; i += 1) {
        const cmd = this.commands[i];
        cmd.moveX = 0;
        cmd.moveZ = 0;
        cmd.firing = false;
        cmd.boost = false;
        cmd.reload = false;
      }
    }
  }

  public toggleAutoMode(): boolean {
    this.autoMode = !this.autoMode;
    this.onAutoModeChange?.(this.autoMode);
    return this.autoMode;
  }

  public getAimWorldPoint(): Readonly<Vec2> | null {
    return this.hasAimWorldPoint ? this.aimWorldPoint : null;
  }

  public update(
    primaryPosition: Readonly<Vec2>,
    projectScreenToWorld: AimProjector,
    dt: number,
  ): void {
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
      const blend = 1 - Math.exp(-16 * Math.max(dt, 0.001));
      this.smoothKbX += (kbX - this.smoothKbX) * blend;
      this.smoothKbZ += (kbZ - this.smoothKbZ) * blend;
    } else {
      const decay = 1 - Math.exp(-18 * Math.max(dt, 0.001));
      this.smoothKbX += (0 - this.smoothKbX) * decay;
      this.smoothKbZ += (0 - this.smoothKbZ) * decay;
      if (Math.hypot(this.smoothKbX, this.smoothKbZ) < 0.02) {
        this.smoothKbX = 0;
        this.smoothKbZ = 0;
      }
    }

    const touchX = this.touchControls.moveX;
    const touchZ = this.touchControls.moveZ;

    if (touchX !== 0 || touchZ !== 0) {
      cmd.moveX = touchX;
      cmd.moveZ = touchZ;
    } else {
      cmd.moveX = this.smoothKbX;
      cmd.moveZ = this.smoothKbZ;
    }

    cmd.boost = this.keys.has('Space') || this.touchControls.boostPressed;
    cmd.autoMode = this.autoMode;
    cmd.reload = this.reloadQueued || this.touchControls.consumeReloadRequest();
    this.reloadQueued = false;

    if (this.touchControls.aimActive) {
      cmd.aimX = this.touchControls.aimX;
      cmd.aimZ = this.touchControls.aimZ;
      cmd.firing = this.touchControls.aimFiring;
      this.hasAimWorldPoint = false;
    } else if (
      this.hasMousePos &&
      projectScreenToWorld(
        this.mouseClientX,
        this.mouseClientY,
        this.aimWorldPoint,
      )
    ) {
      const dx = this.aimWorldPoint.x - primaryPosition.x;
      const dz = this.aimWorldPoint.z - primaryPosition.z;
      const len = Math.hypot(dx, dz);
      if (len > 0.001) {
        cmd.aimX = dx / len;
        cmd.aimZ = dz / len;
      }
      this.hasAimWorldPoint = true;
      cmd.firing = this.mouseFiring;
    } else {
      this.hasAimWorldPoint = false;
      cmd.firing = this.mouseFiring;
    }
  }

  public syncHudFeedback(
    isBoosting: boolean,
    boostCooldownRatio: number,
    isReloading: boolean,
    ammoRatio: number,
    autoMode: boolean,
  ): void {
    this.touchControls.setBoostState(isBoosting, boostCooldownRatio);
    this.touchControls.setWeaponState(isReloading, ammoRatio, autoMode);
  }

  public getCommands(): readonly VehicleCommand[] {
    return this.commands;
  }

  public dispose(): void {
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    window.removeEventListener('pointermove', this.onPointerMoveBound);
    window.removeEventListener('pointerdown', this.onPointerDownBound);
    window.removeEventListener('pointerup', this.onPointerUpBound);
    window.removeEventListener('blur', this.onBlurBound);
    this.touchControls.dispose();
  }
}
