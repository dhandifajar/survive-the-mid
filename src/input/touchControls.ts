const JOYSTICK_MAX_RADIUS = 46;
const JOYSTICK_DEADZONE = 6;
const AIM_MAX_RADIUS = 44;

export class TouchControls {
  private readonly root: HTMLDivElement;
  private readonly joystickZone: HTMLDivElement;
  private readonly joystickBase: HTMLDivElement;
  private readonly joystickKnob: HTMLDivElement;
  private readonly aimZone: HTMLDivElement;
  private readonly aimBase: HTMLDivElement;
  private readonly aimKnob: HTMLDivElement;
  private readonly boostBtn: HTMLButtonElement;
  private readonly reloadBtn: HTMLButtonElement;

  private joystickPointerId: number | null = null;
  private joystickCenterX = 0;
  private joystickCenterY = 0;
  private aimPointerId: number | null = null;
  private aimCenterX = 0;
  private aimCenterY = 0;
  private boostPointerId: number | null = null;
  private reloadPointerId: number | null = null;

  private _moveX = 0;
  private _moveZ = 0;
  private _aimX = 0;
  private _aimZ = -1;
  private _aimActive = false;
  private _aimFiring = false;
  private _boostPressed = false;
  private reloadQueued = false;

  private lastBoostStateKey = '';
  private lastWeaponStateKey = '';
  private joyScale = 1;

  private readonly onJoystickDownBound: (event: PointerEvent) => void;
  private readonly onJoystickMoveBound: (event: PointerEvent) => void;
  private readonly onJoystickUpBound: (event: PointerEvent) => void;
  private readonly onAimDownBound: (event: PointerEvent) => void;
  private readonly onAimMoveBound: (event: PointerEvent) => void;
  private readonly onAimUpBound: (event: PointerEvent) => void;
  private readonly onBoostDownBound: (event: PointerEvent) => void;
  private readonly onBoostUpBound: (event: PointerEvent) => void;
  private readonly onReloadDownBound: (event: PointerEvent) => void;
  private readonly onReloadUpBound: (event: PointerEvent) => void;
  private readonly onAnyTouchBound: (event: PointerEvent) => void;

  constructor(container: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'touch-controls';

    const hasTouch =
      window.matchMedia('(pointer: coarse)').matches ||
      navigator.maxTouchPoints > 0;
    if (hasTouch) {
      this.root.classList.add('is-visible');
    }

    // Left steering joystick
    this.joystickZone = document.createElement('div');
    this.joystickZone.id = 'joystick-zone';
    this.joystickBase = document.createElement('div');
    this.joystickBase.id = 'joystick-base';
    this.joystickKnob = document.createElement('div');
    this.joystickKnob.id = 'joystick-knob';
    this.joystickBase.appendChild(this.joystickKnob);
    this.joystickZone.appendChild(this.joystickBase);

    // Right aim & fire joystick
    this.aimZone = document.createElement('div');
    this.aimZone.id = 'aim-joystick-zone';
    this.aimBase = document.createElement('div');
    this.aimBase.id = 'aim-joystick-base';
    this.aimKnob = document.createElement('div');
    this.aimKnob.id = 'aim-joystick-knob';
    this.aimBase.appendChild(this.aimKnob);
    this.aimZone.appendChild(this.aimBase);

    // Boost & Reload buttons
    this.boostBtn = document.createElement('button');
    this.boostBtn.id = 'boost-btn';
    this.boostBtn.type = 'button';
    this.boostBtn.textContent = 'BOOST';

    this.reloadBtn = document.createElement('button');
    this.reloadBtn.id = 'reload-btn';
    this.reloadBtn.type = 'button';
    this.reloadBtn.textContent = 'ISI';

    this.root.appendChild(this.joystickZone);
    this.root.appendChild(this.aimZone);
    this.root.appendChild(this.boostBtn);
    this.root.appendChild(this.reloadBtn);
    container.appendChild(this.root);

    this.onJoystickDownBound = (event) => this.handleJoystickDown(event);
    this.onJoystickMoveBound = (event) => this.handleJoystickMove(event);
    this.onJoystickUpBound = (event) => this.handleJoystickUp(event);
    this.onAimDownBound = (event) => this.handleAimDown(event);
    this.onAimMoveBound = (event) => this.handleAimMove(event);
    this.onAimUpBound = (event) => this.handleAimUp(event);
    this.onBoostDownBound = (event) => this.handleBoostDown(event);
    this.onBoostUpBound = (event) => this.handleBoostUp(event);
    this.onReloadDownBound = (event) => this.handleReloadDown(event);
    this.onReloadUpBound = (event) => this.handleReloadUp(event);
    this.onAnyTouchBound = (event) => {
      if (event.pointerType === 'touch') {
        this.root.classList.add('is-visible');
      }
    };

    this.joystickZone.addEventListener('pointerdown', this.onJoystickDownBound);
    this.joystickZone.addEventListener('pointermove', this.onJoystickMoveBound);
    this.joystickZone.addEventListener('pointerup', this.onJoystickUpBound);
    this.joystickZone.addEventListener('pointercancel', this.onJoystickUpBound);
    this.joystickZone.addEventListener(
      'lostpointercapture',
      this.onJoystickUpBound,
    );

    this.aimZone.addEventListener('pointerdown', this.onAimDownBound);
    this.aimZone.addEventListener('pointermove', this.onAimMoveBound);
    this.aimZone.addEventListener('pointerup', this.onAimUpBound);
    this.aimZone.addEventListener('pointercancel', this.onAimUpBound);
    this.aimZone.addEventListener('lostpointercapture', this.onAimUpBound);

    this.boostBtn.addEventListener('pointerdown', this.onBoostDownBound);
    this.boostBtn.addEventListener('pointerup', this.onBoostUpBound);
    this.boostBtn.addEventListener('pointercancel', this.onBoostUpBound);
    this.boostBtn.addEventListener('lostpointercapture', this.onBoostUpBound);

    this.reloadBtn.addEventListener('pointerdown', this.onReloadDownBound);
    this.reloadBtn.addEventListener('pointerup', this.onReloadUpBound);
    this.reloadBtn.addEventListener('pointercancel', this.onReloadUpBound);
    this.reloadBtn.addEventListener('lostpointercapture', this.onReloadUpBound);

    window.addEventListener('pointerdown', this.onAnyTouchBound, {
      passive: true,
    });
  }

  public setJoystickScale(scale: number): void {
    const clamped = Math.max(0.7, Math.min(1.55, scale));
    this.joyScale = clamped;
    this.root.style.setProperty('--joy-scale', String(clamped));
  }

  public get moveX(): number {
    return this._moveX;
  }

  public get moveZ(): number {
    return this._moveZ;
  }

  public get aimX(): number {
    return this._aimX;
  }

  public get aimZ(): number {
    return this._aimZ;
  }

  public get aimActive(): boolean {
    return this._aimActive;
  }

  public get aimFiring(): boolean {
    return this._aimFiring;
  }

  public get boostPressed(): boolean {
    return this._boostPressed;
  }

  public consumeReloadRequest(): boolean {
    if (!this.reloadQueued) {
      return false;
    }
    this.reloadQueued = false;
    return true;
  }

  public resetInput(): void {
    this.joystickPointerId = null;
    this.aimPointerId = null;
    this.boostPointerId = null;
    this.reloadPointerId = null;
    this._moveX = 0;
    this._moveZ = 0;
    this._aimActive = false;
    this._aimFiring = false;
    this._boostPressed = false;
    this.reloadQueued = false;
    this.joystickZone.classList.remove('is-dragging');
    this.aimZone.classList.remove('is-dragging');
    this.boostBtn.classList.remove('is-pressed');
    this.reloadBtn.classList.remove('is-pressed');
    this.joystickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
    this.aimKnob.style.transform = 'translate3d(0px, 0px, 0px)';
  }

  public setBoostState(isBoosting: boolean, cooldownRatio: number): void {
    const rounded = Math.round(cooldownRatio * 20);
    const key = `${isBoosting ? 1 : 0}:${rounded}`;
    if (key === this.lastBoostStateKey) {
      return;
    }
    this.lastBoostStateKey = key;

    this.boostBtn.classList.toggle('is-active', isBoosting);
    this.boostBtn.classList.toggle('is-cooldown', !isBoosting && cooldownRatio > 0);
  }

  public setWeaponState(
    isReloading: boolean,
    ammoRatio: number,
    autoMode: boolean,
  ): void {
    const full = ammoRatio >= 0.999 ? 1 : 0;
    const key = `${isReloading ? 1 : 0}:${full}:${autoMode ? 1 : 0}`;
    if (key === this.lastWeaponStateKey) {
      return;
    }
    this.lastWeaponStateKey = key;

    this.aimZone.classList.toggle('is-auto', autoMode);
    this.reloadBtn.classList.toggle('is-reloading', isReloading);
    this.reloadBtn.classList.toggle('is-full', !isReloading && full === 1);
  }

  private handleJoystickDown(event: PointerEvent): void {
    if (this.joystickPointerId !== null) {
      return;
    }
    event.preventDefault();
    this.joystickPointerId = event.pointerId;
    this.joystickZone.setPointerCapture(event.pointerId);

    const rect = this.joystickBase.getBoundingClientRect();
    this.joystickCenterX = rect.left + rect.width / 2;
    this.joystickCenterY = rect.top + rect.height / 2;
    this.joystickZone.classList.add('is-dragging');
    this.updateJoystickVector(event.clientX, event.clientY);
  }

  private handleJoystickMove(event: PointerEvent): void {
    if (event.pointerId !== this.joystickPointerId) {
      return;
    }
    event.preventDefault();
    this.updateJoystickVector(event.clientX, event.clientY);
  }

  private handleJoystickUp(event: PointerEvent): void {
    if (event.pointerId !== this.joystickPointerId) {
      return;
    }
    this.joystickPointerId = null;
    this._moveX = 0;
    this._moveZ = 0;
    this.joystickZone.classList.remove('is-dragging');
    this.joystickKnob.style.transform = 'translate3d(0px, 0px, 0px)';
  }

  private updateJoystickVector(clientX: number, clientY: number): void {
    const dx = clientX - this.joystickCenterX;
    const dy = clientY - this.joystickCenterY;
    const dist = Math.hypot(dx, dy);
    const deadzone = JOYSTICK_DEADZONE * this.joyScale;
    const maxRadius = JOYSTICK_MAX_RADIUS * this.joyScale;

    if (dist <= deadzone) {
      this._moveX = 0;
      this._moveZ = 0;
      this.joystickKnob.style.transform = `translate3d(${dx}px, ${dy}px, 0px)`;
      return;
    }

    const clampedDist = Math.min(dist, maxRadius);
    const nx = dx / dist;
    const ny = dy / dist;
    const magnitude = (clampedDist - deadzone) / (maxRadius - deadzone);

    this._moveX = nx * magnitude;
    this._moveZ = ny * magnitude;
    this.joystickKnob.style.transform = `translate3d(${nx * clampedDist}px, ${ny * clampedDist}px, 0px)`;
  }

  private handleAimDown(event: PointerEvent): void {
    if (this.aimPointerId !== null) {
      return;
    }
    event.preventDefault();
    this.aimPointerId = event.pointerId;
    this._aimActive = true;
    this.aimZone.setPointerCapture(event.pointerId);

    const rect = this.aimBase.getBoundingClientRect();
    this.aimCenterX = rect.left + rect.width / 2;
    this.aimCenterY = rect.top + rect.height / 2;
    this.aimZone.classList.add('is-dragging');
    this.updateAimVector(event.clientX, event.clientY);
  }

  private handleAimMove(event: PointerEvent): void {
    if (event.pointerId !== this.aimPointerId) {
      return;
    }
    event.preventDefault();
    this.updateAimVector(event.clientX, event.clientY);
  }

  private handleAimUp(event: PointerEvent): void {
    if (event.pointerId !== this.aimPointerId) {
      return;
    }
    this.aimPointerId = null;
    this._aimActive = false;
    this._aimFiring = false;
    this.aimZone.classList.remove('is-dragging');
    this.aimKnob.style.transform = 'translate3d(0px, 0px, 0px)';
  }

  private updateAimVector(clientX: number, clientY: number): void {
    const dx = clientX - this.aimCenterX;
    const dy = clientY - this.aimCenterY;
    const dist = Math.hypot(dx, dy);
    const deadzone = JOYSTICK_DEADZONE * this.joyScale;
    const maxRadius = AIM_MAX_RADIUS * this.joyScale;

    if (dist <= deadzone) {
      this._aimFiring = false;
      this.aimKnob.style.transform = `translate3d(${dx}px, ${dy}px, 0px)`;
      return;
    }

    const clampedDist = Math.min(dist, maxRadius);
    const nx = dx / dist;
    const ny = dy / dist;

    this._aimX = nx;
    this._aimZ = ny;
    this._aimFiring = true;
    this.aimKnob.style.transform = `translate3d(${nx * clampedDist}px, ${ny * clampedDist}px, 0px)`;
  }

  private handleBoostDown(event: PointerEvent): void {
    if (this.boostPointerId !== null) {
      return;
    }
    event.preventDefault();
    this.boostPointerId = event.pointerId;
    this.boostBtn.setPointerCapture(event.pointerId);
    this._boostPressed = true;
    this.boostBtn.classList.add('is-pressed');
  }

  private handleBoostUp(event: PointerEvent): void {
    if (event.pointerId !== this.boostPointerId) {
      return;
    }
    this.boostPointerId = null;
    this._boostPressed = false;
    this.boostBtn.classList.remove('is-pressed');
  }

  private handleReloadDown(event: PointerEvent): void {
    if (this.reloadPointerId !== null) {
      return;
    }
    event.preventDefault();
    this.reloadPointerId = event.pointerId;
    this.reloadBtn.setPointerCapture(event.pointerId);
    this.reloadQueued = true;
    this.reloadBtn.classList.add('is-pressed');
  }

  private handleReloadUp(event: PointerEvent): void {
    if (event.pointerId !== this.reloadPointerId) {
      return;
    }
    this.reloadPointerId = null;
    this.reloadBtn.classList.remove('is-pressed');
  }

  public dispose(): void {
    this.joystickZone.removeEventListener(
      'pointerdown',
      this.onJoystickDownBound,
    );
    this.joystickZone.removeEventListener(
      'pointermove',
      this.onJoystickMoveBound,
    );
    this.joystickZone.removeEventListener('pointerup', this.onJoystickUpBound);
    this.joystickZone.removeEventListener(
      'pointercancel',
      this.onJoystickUpBound,
    );
    this.joystickZone.removeEventListener(
      'lostpointercapture',
      this.onJoystickUpBound,
    );

    this.aimZone.removeEventListener('pointerdown', this.onAimDownBound);
    this.aimZone.removeEventListener('pointermove', this.onAimMoveBound);
    this.aimZone.removeEventListener('pointerup', this.onAimUpBound);
    this.aimZone.removeEventListener('pointercancel', this.onAimUpBound);
    this.aimZone.removeEventListener('lostpointercapture', this.onAimUpBound);

    this.boostBtn.removeEventListener('pointerdown', this.onBoostDownBound);
    this.boostBtn.removeEventListener('pointerup', this.onBoostUpBound);
    this.boostBtn.removeEventListener('pointercancel', this.onBoostUpBound);
    this.boostBtn.removeEventListener('lostpointercapture', this.onBoostUpBound);

    this.reloadBtn.removeEventListener('pointerdown', this.onReloadDownBound);
    this.reloadBtn.removeEventListener('pointerup', this.onReloadUpBound);
    this.reloadBtn.removeEventListener('pointercancel', this.onReloadUpBound);
    this.reloadBtn.removeEventListener(
      'lostpointercapture',
      this.onReloadUpBound,
    );

    window.removeEventListener('pointerdown', this.onAnyTouchBound);
    this.root.remove();
  }
}
