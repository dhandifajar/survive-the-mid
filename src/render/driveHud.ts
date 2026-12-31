import { VEHICLES } from '../data/vehicles';
import { PRIMARY_WEAPONS } from '../data/weapons';
import type { VehicleState } from '../simulation/types';

export class DriveHud {
  private readonly element: HTMLDivElement;
  private readonly hpStatus: HTMLSpanElement;
  private readonly hpFill: HTMLDivElement;
  private readonly speedValue: HTMLSpanElement;
  private readonly killValue: HTMLSpanElement;
  private readonly boostStatus: HTMLSpanElement;
  private readonly boostFill: HTMLDivElement;
  private readonly ammoStatus: HTMLSpanElement;
  private readonly ammoFill: HTMLDivElement;
  private readonly hint: HTMLDivElement;

  private readonly destroyedOverlay: HTMLDivElement;
  private readonly destroyedStats: HTMLParagraphElement;
  private readonly restartButton: HTMLButtonElement;
  private readonly onRestartClickBound: () => void;

  private lastHpText = '';
  private lastHpFillKey = '';
  private lastSpeedText = '';
  private lastKillText = '';
  private lastBoostText = '';
  private lastBoostFillKey = '';
  private lastAmmoText = '';
  private lastAmmoFillKey = '';
  private lastDestroyedVisible = false;

  constructor(container: HTMLElement, onRestart: () => void) {
    this.element = document.createElement('div');
    this.element.id = 'drive-hud';

    const hpRow = document.createElement('div');
    hpRow.className = 'drive-hud-row';
    const hpLabel = document.createElement('span');
    hpLabel.className = 'drive-hud-label';
    hpLabel.textContent = 'HP';
    this.hpStatus = document.createElement('span');
    this.hpStatus.className = 'drive-hud-status is-hp-ok';
    this.hpStatus.textContent = '100/100';
    hpRow.appendChild(hpLabel);
    hpRow.appendChild(this.hpStatus);

    const hpTrack = document.createElement('div');
    hpTrack.className = 'hud-bar-track';
    this.hpFill = document.createElement('div');
    this.hpFill.className = 'hp-bar-fill is-ok';
    this.hpFill.style.width = '100%';
    hpTrack.appendChild(this.hpFill);

    const speedRow = document.createElement('div');
    speedRow.className = 'drive-hud-row';
    const speedLabel = document.createElement('span');
    speedLabel.className = 'drive-hud-label';
    speedLabel.textContent = 'KEC';
    this.speedValue = document.createElement('span');
    this.speedValue.className = 'drive-hud-value';
    this.speedValue.textContent = '0 km/h';
    speedRow.appendChild(speedLabel);
    speedRow.appendChild(this.speedValue);

    const killRow = document.createElement('div');
    killRow.className = 'drive-hud-row';
    const killLabel = document.createElement('span');
    killLabel.className = 'drive-hud-label';
    killLabel.textContent = 'KILL';
    this.killValue = document.createElement('span');
    this.killValue.className = 'drive-hud-value';
    this.killValue.textContent = '0';
    killRow.appendChild(killLabel);
    killRow.appendChild(this.killValue);

    const boostRow = document.createElement('div');
    boostRow.className = 'drive-hud-row';
    const boostLabel = document.createElement('span');
    boostLabel.className = 'drive-hud-label';
    boostLabel.textContent = 'BOOST';
    this.boostStatus = document.createElement('span');
    this.boostStatus.className = 'drive-hud-status is-ready';
    this.boostStatus.textContent = 'SIAP';
    boostRow.appendChild(boostLabel);
    boostRow.appendChild(this.boostStatus);

    const boostTrack = document.createElement('div');
    boostTrack.className = 'hud-bar-track';
    this.boostFill = document.createElement('div');
    this.boostFill.className = 'boost-bar-fill is-ready';
    boostTrack.appendChild(this.boostFill);

    const ammoRow = document.createElement('div');
    ammoRow.className = 'drive-hud-row';
    const ammoLabel = document.createElement('span');
    ammoLabel.className = 'drive-hud-label';
    ammoLabel.textContent = 'PELURU';
    this.ammoStatus = document.createElement('span');
    this.ammoStatus.className = 'drive-hud-status is-ready';
    this.ammoStatus.textContent = '30/30';
    ammoRow.appendChild(ammoLabel);
    ammoRow.appendChild(this.ammoStatus);

    const ammoTrack = document.createElement('div');
    ammoTrack.className = 'hud-bar-track';
    this.ammoFill = document.createElement('div');
    this.ammoFill.className = 'ammo-bar-fill';
    ammoTrack.appendChild(this.ammoFill);

    this.element.appendChild(hpRow);
    this.element.appendChild(hpTrack);
    this.element.appendChild(speedRow);
    this.element.appendChild(killRow);
    this.element.appendChild(boostRow);
    this.element.appendChild(boostTrack);
    this.element.appendChild(ammoRow);
    this.element.appendChild(ammoTrack);
    container.appendChild(this.element);

    this.hint = document.createElement('div');
    this.hint.id = 'controls-hint';
    this.hint.textContent =
      'WASD: Setir · Mouse/Klik: Bidik & Tembak · R: Reload · Spasi: Boost · T: Auto';
    container.appendChild(this.hint);

    this.destroyedOverlay = document.createElement('div');
    this.destroyedOverlay.id = 'destroyed-overlay';

    const card = document.createElement('div');
    card.className = 'destroyed-card';
    const title = document.createElement('h2');
    title.textContent = 'KENDARAAN HANCUR';
    this.destroyedStats = document.createElement('p');
    this.destroyedStats.textContent = 'Monster dikalahkan: 0';
    this.restartButton = document.createElement('button');
    this.restartButton.type = 'button';
    this.restartButton.className = 'destroyed-restart-btn';
    this.restartButton.textContent = 'MAIN LAGI (Enter)';

    this.onRestartClickBound = () => {
      onRestart();
      this.restartButton.blur();
    };
    this.restartButton.addEventListener('click', this.onRestartClickBound);

    card.appendChild(title);
    card.appendChild(this.destroyedStats);
    card.appendChild(this.restartButton);
    this.destroyedOverlay.appendChild(card);
    container.appendChild(this.destroyedOverlay);
  }

  public update(vehicle: Readonly<VehicleState>, killCount: number): void {
    const config = VEHICLES[vehicle.typeId];
    const weapon = PRIMARY_WEAPONS[vehicle.weaponId];

    const hpRounded = Math.ceil(vehicle.hp);
    const hpText = `${hpRounded}/${vehicle.maxHp}`;
    if (hpText !== this.lastHpText) {
      this.lastHpText = hpText;
      this.hpStatus.textContent = hpText;
    }

    const hpRatio =
      vehicle.maxHp > 0 ? Math.max(0, Math.min(1, vehicle.hp / vehicle.maxHp)) : 0;
    const hpPercent = Math.round(hpRatio * 100);
    const hpClass =
      vehicle.hitFlashTimer > 0
        ? 'is-hit'
        : hpRatio <= 0.3
          ? 'is-low'
          : hpRatio <= 0.6
            ? 'is-mid'
            : 'is-ok';
    const hpKey = `${hpClass}:${hpPercent}`;
    if (hpKey !== this.lastHpFillKey) {
      this.lastHpFillKey = hpKey;
      this.hpFill.className = `hp-bar-fill ${hpClass}`;
      this.hpFill.style.width = `${hpPercent}%`;
      this.hpStatus.className = `drive-hud-status is-hp-${hpClass.replace('is-', '')}`;
    }

    const kmh = Math.round(vehicle.speed * 3.6);
    const speedText = `${kmh} km/h`;
    if (speedText !== this.lastSpeedText) {
      this.lastSpeedText = speedText;
      this.speedValue.textContent = speedText;
    }

    const killText = String(killCount);
    if (killText !== this.lastKillText) {
      this.lastKillText = killText;
      this.killValue.textContent = killText;
      this.destroyedStats.textContent = `Monster dikalahkan: ${killCount}`;
    }

    let boostText = 'SIAP';
    let boostClass = 'is-ready';
    let boostRatio = 1;

    if (vehicle.isBoosting) {
      boostText = 'BOOST!';
      boostClass = 'is-active';
      boostRatio = Math.max(
        0,
        Math.min(1, vehicle.boostRemaining / config.boostDuration),
      );
    } else if (vehicle.boostCooldown > 0) {
      boostText = `${vehicle.boostCooldown.toFixed(1)}s`;
      boostClass = 'is-cooldown';
      boostRatio = Math.max(
        0,
        Math.min(1, 1 - vehicle.boostCooldown / config.boostCooldown),
      );
    }

    if (boostText !== this.lastBoostText) {
      this.lastBoostText = boostText;
      this.boostStatus.textContent = boostText;
    }

    const boostPercent = Math.round(boostRatio * 100);
    const boostKey = `${boostClass}:${boostPercent}`;
    if (boostKey !== this.lastBoostFillKey) {
      this.lastBoostFillKey = boostKey;
      this.boostStatus.className = `drive-hud-status ${boostClass}`;
      this.boostFill.className = `boost-bar-fill ${boostClass}`;
      this.boostFill.style.width = `${boostPercent}%`;
    }

    let ammoText = `${vehicle.ammo}/${vehicle.maxAmmo}`;
    let ammoClass = vehicle.ammo <= 5 ? 'is-low' : '';
    let ammoRatio =
      vehicle.maxAmmo > 0 ? Math.max(0, Math.min(1, vehicle.ammo / vehicle.maxAmmo)) : 0;

    if (vehicle.reloadRemaining > 0) {
      ammoText = `RELOAD ${vehicle.reloadRemaining.toFixed(1)}s`;
      ammoClass = 'is-reloading';
      ammoRatio = Math.max(
        0,
        Math.min(1, 1 - vehicle.reloadRemaining / weapon.reloadDuration),
      );
    }

    if (ammoText !== this.lastAmmoText) {
      this.lastAmmoText = ammoText;
      this.ammoStatus.textContent = ammoText;
    }

    const ammoPercent = Math.round(ammoRatio * 100);
    const ammoKey = `${ammoClass}:${ammoPercent}`;
    if (ammoKey !== this.lastAmmoFillKey) {
      this.lastAmmoFillKey = ammoKey;
      this.ammoStatus.className = `drive-hud-status ${ammoClass}`.trim();
      this.ammoFill.className = `ammo-bar-fill ${ammoClass}`.trim();
      this.ammoFill.style.width = `${ammoPercent}%`;
    }

    if (vehicle.destroyed !== this.lastDestroyedVisible) {
      this.lastDestroyedVisible = vehicle.destroyed;
      this.destroyedOverlay.classList.toggle('is-visible', vehicle.destroyed);
    }
  }

  public dispose(): void {
    this.restartButton.removeEventListener('click', this.onRestartClickBound);
    this.element.remove();
    this.hint.remove();
    this.destroyedOverlay.remove();
  }
}
