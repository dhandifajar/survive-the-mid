import { MONSTERS } from '../data/monsters';
import { VEHICLES } from '../data/vehicles';
import { PRIMARY_WEAPONS } from '../data/weapons';
import type { SimulationState, VehicleState } from '../simulation/types';
import { getUpgradeDisplaySummary } from '../simulation/world';

export class DriveHud {
  private readonly element: HTMLDivElement;
  private readonly vehicleNameEl: HTMLSpanElement;
  private readonly mudBadgeEl: HTMLSpanElement;
  private readonly killBadgeEl: HTMLSpanElement;
  private readonly xpHud: HTMLDivElement;
  private readonly xpLevelText: HTMLSpanElement;
  private readonly xpValueText: HTMLSpanElement;
  private readonly xpFill: HTMLDivElement;
  private readonly buildStrip: HTMLDivElement;
  private readonly bossHud: HTMLDivElement;
  private readonly bossNameText: HTMLSpanElement;
  private readonly bossHpText: HTMLSpanElement;
  private readonly bossHpFill: HTMLDivElement;
  private readonly hpStatus: HTMLSpanElement;
  private readonly hpFill: HTMLDivElement;
  private readonly speedValue: HTMLSpanElement;
  private readonly boostStatus: HTMLSpanElement;
  private readonly boostFill: HTMLDivElement;
  private readonly ammoStatus: HTMLSpanElement;
  private readonly ammoFill: HTMLDivElement;
  private readonly hint: HTMLDivElement;

  private readonly destroyedOverlay: HTMLDivElement;
  private readonly destroyedStats: HTMLParagraphElement;
  private readonly restartButton: HTMLButtonElement;
  private readonly onRestartClickBound: () => void;

  private lastVehicleName = '';
  private lastInMud = false;
  private lastHpText = '';
  private lastHpFillKey = '';
  private lastSpeedText = '';
  private lastKillText = '';
  private lastBoostText = '';
  private lastBoostFillKey = '';
  private lastAmmoText = '';
  private lastAmmoFillKey = '';
  private lastXpKey = '';
  private lastBuildKey = '';
  private lastBossKey = '';
  private lastDestroyedVisible = false;

  constructor(container: HTMLElement, onRestart: () => void) {
    // Top-center XP & build HUD
    this.xpHud = document.createElement('div');
    this.xpHud.id = 'xp-hud';

    const xpRow = document.createElement('div');
    xpRow.className = 'xp-hud-row';
    this.xpLevelText = document.createElement('span');
    this.xpLevelText.className = 'xp-level';
    this.xpLevelText.textContent = 'LV 1';
    this.xpValueText = document.createElement('span');
    this.xpValueText.className = 'xp-value';
    this.xpValueText.textContent = '0 / 10 XP';
    xpRow.appendChild(this.xpLevelText);
    xpRow.appendChild(this.xpValueText);

    const xpTrack = document.createElement('div');
    xpTrack.className = 'xp-bar-track';
    this.xpFill = document.createElement('div');
    this.xpFill.className = 'xp-bar-fill';
    this.xpFill.style.width = '0%';
    xpTrack.appendChild(this.xpFill);

    this.buildStrip = document.createElement('div');
    this.buildStrip.id = 'build-strip';

    this.xpHud.appendChild(xpRow);
    this.xpHud.appendChild(xpTrack);
    this.xpHud.appendChild(this.buildStrip);
    container.appendChild(this.xpHud);

    // Boss HP bar
    this.bossHud = document.createElement('div');
    this.bossHud.id = 'boss-hp-hud';
    const bossRow = document.createElement('div');
    bossRow.className = 'boss-hud-row';
    this.bossNameText = document.createElement('span');
    this.bossNameText.className = 'boss-name';
    this.bossNameText.textContent = '◆ RAJA GENDERUWO ◆';
    this.bossHpText = document.createElement('span');
    this.bossHpText.className = 'boss-hp-text';
    this.bossHpText.textContent = '0/0';
    bossRow.appendChild(this.bossNameText);
    bossRow.appendChild(this.bossHpText);
    const bossTrack = document.createElement('div');
    bossTrack.className = 'boss-bar-track';
    this.bossHpFill = document.createElement('div');
    this.bossHpFill.className = 'boss-bar-fill';
    bossTrack.appendChild(this.bossHpFill);
    this.bossHud.appendChild(bossRow);
    this.bossHud.appendChild(bossTrack);
    container.appendChild(this.bossHud);

    // Top-right Vehicle status card (Nusantara theme)
    this.element = document.createElement('div');
    this.element.id = 'drive-hud';

    const headerRow = document.createElement('div');
    headerRow.className = 'drive-hud-header';

    const titleLeft = document.createElement('div');
    titleLeft.className = 'drive-hud-title-group';
    this.vehicleNameEl = document.createElement('span');
    this.vehicleNameEl.className = 'drive-vehicle-name';
    this.vehicleNameEl.textContent = 'VAN';
    this.mudBadgeEl = document.createElement('span');
    this.mudBadgeEl.className = 'mud-badge';
    this.mudBadgeEl.textContent = 'LUMPUR';
    titleLeft.appendChild(this.vehicleNameEl);
    titleLeft.appendChild(this.mudBadgeEl);

    this.killBadgeEl = document.createElement('span');
    this.killBadgeEl.className = 'kill-badge';
    this.killBadgeEl.textContent = '☠ 0';

    headerRow.appendChild(titleLeft);
    headerRow.appendChild(this.killBadgeEl);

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
    hpTrack.className = 'hud-bar-track is-thick';
    this.hpFill = document.createElement('div');
    this.hpFill.className = 'hp-bar-fill is-ok';
    this.hpFill.style.width = '100%';
    hpTrack.appendChild(this.hpFill);

    const speedRow = document.createElement('div');
    speedRow.className = 'drive-hud-row';
    const speedLabel = document.createElement('span');
    speedLabel.className = 'drive-hud-label';
    speedLabel.textContent = 'KECEPATAN';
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

    this.element.appendChild(headerRow);
    this.element.appendChild(hpRow);
    this.element.appendChild(hpTrack);
    this.element.appendChild(speedRow);
    this.element.appendChild(boostRow);
    this.element.appendChild(boostTrack);
    this.element.appendChild(ammoRow);
    this.element.appendChild(ammoTrack);
    container.appendChild(this.element);

    this.hint = document.createElement('div');
    this.hint.id = 'controls-hint';
    this.hint.textContent =
      'WASD: Setir · Klik: Tembak · R: Reload · Spasi: Boost · T: Auto';
    container.appendChild(this.hint);

    this.destroyedOverlay = document.createElement('div');
    this.destroyedOverlay.id = 'destroyed-overlay';

    const card = document.createElement('div');
    card.className = 'destroyed-card';
    const crest = document.createElement('div');
    crest.className = 'destroyed-crest';
    crest.textContent = '◆ MALAM BERAKHIR ◆';
    const title = document.createElement('h2');
    title.textContent = 'KENDARAAN HANCUR';
    this.destroyedStats = document.createElement('p');
    this.destroyedStats.textContent = 'Monster dikalahkan: 0';
    this.restartButton = document.createElement('button');
    this.restartButton.type = 'button';
    this.restartButton.className = 'destroyed-restart-btn';
    this.restartButton.textContent = 'BANGKIT LAGI (Enter)';

    this.onRestartClickBound = () => {
      onRestart();
      this.restartButton.blur();
    };
    this.restartButton.addEventListener('click', this.onRestartClickBound);

    card.appendChild(crest);
    card.appendChild(title);
    card.appendChild(this.destroyedStats);
    card.appendChild(this.restartButton);
    this.destroyedOverlay.appendChild(card);
    container.appendChild(this.destroyedOverlay);
  }

  public update(
    vehicle: Readonly<VehicleState>,
    state: Readonly<SimulationState>,
  ): void {
    const config = VEHICLES[vehicle.typeId];
    const weapon = PRIMARY_WEAPONS[vehicle.weaponId];
    const killCount = state.killCount;

    const vehName = config.name.toUpperCase();
    if (vehName !== this.lastVehicleName) {
      this.lastVehicleName = vehName;
      this.vehicleNameEl.textContent = vehName;
    }

    if (vehicle.inMud !== this.lastInMud) {
      this.lastInMud = vehicle.inMud;
      this.mudBadgeEl.classList.toggle('is-visible', vehicle.inMud);
    }

    const xpPercent =
      state.xpToNext > 0
        ? Math.max(0, Math.min(100, Math.round((state.xp / state.xpToNext) * 100)))
        : 0;
    const xpKey = `${state.level}:${state.xp}:${state.xpToNext}:${xpPercent}`;
    if (xpKey !== this.lastXpKey) {
      this.lastXpKey = xpKey;
      this.xpLevelText.textContent = `LV ${state.level}`;
      this.xpValueText.textContent = `${state.xp} / ${state.xpToNext} XP`;
      this.xpFill.style.width = `${xpPercent}%`;
    }

    const badges = getUpgradeDisplaySummary(vehicle);
    const buildKey = badges.join('|');
    if (buildKey !== this.lastBuildKey) {
      this.lastBuildKey = buildKey;
      this.buildStrip.textContent = '';
      for (let i = 0; i < badges.length; i += 1) {
        const chip = document.createElement('span');
        const label = badges[i];
        let catClass = 'is-primary';
        if (
          label.startsWith('Gergaji') ||
          label.startsWith('Obor') ||
          label.startsWith('Petir')
        ) {
          catClass = 'is-auto';
        } else if (
          label.startsWith('Magnet') ||
          label.startsWith('Baja') ||
          label.startsWith('Turbo')
        ) {
          catClass = 'is-passive';
        }
        chip.className = `build-chip ${catClass}`;
        chip.textContent = label;
        this.buildStrip.appendChild(chip);
      }
    }

    const boss =
      state.activeBossIndex !== -1 ? state.enemies[state.activeBossIndex] : null;
    if (boss && boss.active) {
      const bCfg = MONSTERS[boss.typeId];
      const hpCeil = Math.max(0, Math.ceil(boss.hp));
      const bPct =
        boss.maxHp > 0 ? Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100)) : 0;
      const bKey = `${boss.id}:${hpCeil}:${Math.round(bPct)}:${boss.enraged ? 1 : 0}`;
      if (bKey !== this.lastBossKey) {
        this.lastBossKey = bKey;
        this.bossHud.classList.add('is-visible');
        this.bossNameText.textContent = boss.enraged
          ? `◆ ${bCfg.name.toUpperCase()} (MENGAMUK!) ◆`
          : `◆ ${bCfg.name.toUpperCase()} ◆`;
        this.bossHpText.textContent = `${hpCeil}/${boss.maxHp}`;
        this.bossHpFill.style.width = `${bPct}%`;
      }
    } else if (this.lastBossKey !== '') {
      this.lastBossKey = '';
      this.bossHud.classList.remove('is-visible');
    }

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

    const killText = `☠ ${killCount}`;
    if (killText !== this.lastKillText) {
      this.lastKillText = killText;
      this.killBadgeEl.textContent = killText;
      this.destroyedStats.textContent = `Level ${state.level} · Monster dikalahkan: ${killCount}`;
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
      vehicle.maxAmmo > 0
        ? Math.max(0, Math.min(1, vehicle.ammo / vehicle.maxAmmo))
        : 0;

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
    this.xpHud.remove();
    this.bossHud.remove();
    this.element.remove();
    this.hint.remove();
    this.destroyedOverlay.remove();
  }
}
