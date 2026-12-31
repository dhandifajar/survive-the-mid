import { VEHICLES } from '../data/vehicles';
import type { VehicleState } from '../simulation/types';

export class DriveHud {
  private readonly element: HTMLDivElement;
  private readonly speedValue: HTMLSpanElement;
  private readonly boostStatus: HTMLSpanElement;
  private readonly boostFill: HTMLDivElement;
  private readonly hint: HTMLDivElement;
  private lastSpeedText = '';
  private lastBoostText = '';
  private lastFillKey = '';

  constructor(container: HTMLElement) {
    this.element = document.createElement('div');
    this.element.id = 'drive-hud';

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

    const barTrack = document.createElement('div');
    barTrack.className = 'boost-bar-track';
    this.boostFill = document.createElement('div');
    this.boostFill.className = 'boost-bar-fill is-ready';
    barTrack.appendChild(this.boostFill);

    this.element.appendChild(speedRow);
    this.element.appendChild(boostRow);
    this.element.appendChild(barTrack);
    container.appendChild(this.element);

    this.hint = document.createElement('div');
    this.hint.id = 'controls-hint';
    this.hint.textContent = 'WASD: Setir · Spasi: Boost · C: Ganti Kamera';
    container.appendChild(this.hint);
  }

  public update(vehicle: Readonly<VehicleState>): void {
    const config = VEHICLES[vehicle.typeId];
    const kmh = Math.round(vehicle.speed * 3.6);
    const speedText = `${kmh} km/h`;
    if (speedText !== this.lastSpeedText) {
      this.lastSpeedText = speedText;
      this.speedValue.textContent = speedText;
    }

    let statusText = 'SIAP';
    let stateClass = 'is-ready';
    let ratio = 1;

    if (vehicle.isBoosting) {
      statusText = 'BOOST!';
      stateClass = 'is-active';
      ratio = Math.max(0, Math.min(1, vehicle.boostRemaining / config.boostDuration));
    } else if (vehicle.boostCooldown > 0) {
      statusText = `${vehicle.boostCooldown.toFixed(1)}s`;
      stateClass = 'is-cooldown';
      ratio = Math.max(
        0,
        Math.min(1, 1 - vehicle.boostCooldown / config.boostCooldown),
      );
    }

    if (statusText !== this.lastBoostText) {
      this.lastBoostText = statusText;
      this.boostStatus.textContent = statusText;
    }

    const fillPercent = Math.round(ratio * 100);
    const fillKey = `${stateClass}:${fillPercent}`;
    if (fillKey !== this.lastFillKey) {
      this.lastFillKey = fillKey;
      this.boostStatus.className = `drive-hud-status ${stateClass}`;
      this.boostFill.className = `boost-bar-fill ${stateClass}`;
      this.boostFill.style.width = `${fillPercent}%`;
    }
  }

  public dispose(): void {
    this.element.remove();
    this.hint.remove();
  }
}
