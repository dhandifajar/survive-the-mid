const JOYSTICK_MAX_RADIUS = 46;
const JOYSTICK_DEADZONE = 6;

export class TouchControls {
  private readonly root: HTMLDivElement;
  private readonly joystickZone: HTMLDivElement;
  private readonly joystickBase: HTMLDivElement;
  private readonly joystickKnob: HTMLDivElement;
  private readonly boostBtn: HTMLButtonElement;

  private joystickPointerId: number | null = null;
  private joystickCenterX = 0;
  private joystickCenterY = 0;
  private boostPointerId: number | null = null;

  private _moveX = 0;
  private _moveZ = 0;
  private _boostPressed = false;
  private lastBoostStateKey = '';

  private readonly onJoystickDownBound: (event: PointerEvent) => void;
  private readonly onJoystickMoveBound: (event: PointerEvent) => void;
  private readonly onJoystickUpBound: (event: PointerEvent) => void;
  private readonly onBoostDownBound: (event: PointerEvent) => void;
  private readonly onBoostUpBound: (event: PointerEvent) => void;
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

    this.joystickZone = document.createElement('div');
    this.joystickZone.id = 'joystick-zone';

    this.joystickBase = document.createElement('div');
    this.joystickBase.id = 'joystick-base';

    this.joystickKnob = document.createElement('div');
    this.joystickKnob.id = 'joystick-knob';

    this.joystickBase.appendChild(this.joystickKnob);
    this.joystickZone.appendChild(this.joystickBase);

    this.boostBtn = document.createElement('button');
    this.boostBtn.id = 'boost-btn';
    this.boostBtn.type = 'button';
    this.boostBtn.textContent = 'BOOST';

    this.root.appendChild(this.joystickZone);
    this.root.appendChild(this.boostBtn);
    container.appendChild(this.root);

    this.onJoystickDownBound = (event) => this.handleJoystickDown(event);
    this.onJoystickMoveBound = (event) => this.handleJoystickMove(event);
    this.onJoystickUpBound = (event) => this.handleJoystickUp(event);
    this.onBoostDownBound = (event) => this.handleBoostDown(event);
    this.onBoostUpBound = (event) => this.handleBoostUp(event);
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

    this.boostBtn.addEventListener('pointerdown', this.onBoostDownBound);
    this.boostBtn.addEventListener('pointerup', this.onBoostUpBound);
    this.boostBtn.addEventListener('pointercancel', this.onBoostUpBound);
    this.boostBtn.addEventListener('lostpointercapture', this.onBoostUpBound);

    window.addEventListener('pointerdown', this.onAnyTouchBound, {
      passive: true,
    });
  }

  public get moveX(): number {
    return this._moveX;
  }

  public get moveZ(): number {
    return this._moveZ;
  }

  public get boostPressed(): boolean {
    return this._boostPressed;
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

    if (dist <= JOYSTICK_DEADZONE) {
      this._moveX = 0;
      this._moveZ = 0;
      this.joystickKnob.style.transform = `translate3d(${dx}px, ${dy}px, 0px)`;
      return;
    }

    const clampedDist = Math.min(dist, JOYSTICK_MAX_RADIUS);
    const nx = dx / dist;
    const ny = dy / dist;
    const magnitude =
      (clampedDist - JOYSTICK_DEADZONE) /
      (JOYSTICK_MAX_RADIUS - JOYSTICK_DEADZONE);

    this._moveX = nx * magnitude;
    this._moveZ = ny * magnitude;
    this.joystickKnob.style.transform = `translate3d(${nx * clampedDist}px, ${ny * clampedDist}px, 0px)`;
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

    this.boostBtn.removeEventListener('pointerdown', this.onBoostDownBound);
    this.boostBtn.removeEventListener('pointerup', this.onBoostUpBound);
    this.boostBtn.removeEventListener('pointercancel', this.onBoostUpBound);
    this.boostBtn.removeEventListener('lostpointercapture', this.onBoostUpBound);

    window.removeEventListener('pointerdown', this.onAnyTouchBound);
    this.root.remove();
  }
}
