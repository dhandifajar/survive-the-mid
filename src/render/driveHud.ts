import { DIFFICULTIES } from '../data/gameConfig';
import { MONSTERS } from '../data/monsters';
import { VEHICLES } from '../data/vehicles';
import { PRIMARY_WEAPONS } from '../data/weapons';
import type { SimulationState, VehicleState } from '../simulation/types';
import {
  isFullscreenActive,
  isFullscreenSupported,
  onFullscreenChange,
  toggleFullscreen,
} from './fullscreen';
import { formatTimeMMSS } from './menuOverlay';

const FS_ENTER_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>';
const FS_EXIT_ICON =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v3a2 2 0 0 1-2 2H3"/><path d="M16 3v3a2 2 0 0 0 2 2h3"/><path d="M8 21v-3a2 2 0 0 0-2-2H3"/><path d="M16 21v-3a2 2 0 0 1 2-2h3"/></svg>';

export class DriveHud {
  private readonly element: HTMLDivElement;
  private readonly vehicleNameEl: HTMLSpanElement;
  private readonly mudBadgeEl: HTMLSpanElement;
  private readonly fogBadgeEl: HTMLSpanElement;
  private readonly killBadgeEl: HTMLSpanElement;
  private readonly topCenterDock: HTMLDivElement;
  private readonly xpHud: HTMLDivElement;
  private readonly xpLevelText: HTMLSpanElement;
  private readonly timerText: HTMLSpanElement;
  private readonly xpValueText: HTMLSpanElement;
  private readonly xpFill: HTMLDivElement;
  private readonly bossHud: HTMLDivElement;
  private readonly bossNameText: HTMLSpanElement;
  private readonly bossHpText: HTMLSpanElement;
  private readonly bossHpFill: HTMLDivElement;
  private readonly poiToastEl: HTMLDivElement;
  private readonly noticeToastEl: HTMLDivElement;
  private readonly teamHudEl: HTMLDivElement;
  private readonly downedBannerEl: HTMLDivElement;
  private readonly downedTitleEl: HTMLDivElement;
  private readonly downedFillEl: HTMLDivElement;
  private lastTeamKey = '';
  private lastDownedKey = '';
  private noticeText = '';
  private noticeTimer = 0;
  private lastNoticeVisible = false;
  private lastNoticeText = '';
  private readonly pauseButton: HTMLButtonElement;
  private readonly fsButton: HTMLButtonElement;
  private readonly onPausePointerDownBound: (event: PointerEvent) => void;
  private readonly onPauseClickBound: () => void;
  private readonly onFsClickBound: () => void;
  private readonly unsubscribeFs: () => void;
  private readonly hpStatus: HTMLSpanElement;
  private readonly hpFill: HTMLDivElement;
  private readonly speedValue: HTMLSpanElement;
  private readonly boostStatus: HTMLSpanElement;
  private readonly boostFill: HTMLDivElement;
  private readonly ammoStatus: HTMLSpanElement;
  private readonly ammoFill: HTMLDivElement;
  private readonly hint: HTMLDivElement;

  private lastVehicleName = '';
  private lastSurfaceState = '';
  private lastFogAlert = false;
  private lastHpText = '';
  private lastHpFillKey = '';
  private lastSpeedText = '';
  private lastKillText = '';
  private lastTimerKey = '';
  private lastBoostText = '';
  private lastBoostFillKey = '';
  private lastAmmoText = '';
  private lastAmmoFillKey = '';
  private lastXpKey = '';
  private lastBossKey = '';
  private lastPoiToastKey = '';

  constructor(container: HTMLElement, onPause: () => void) {
    // Top-center stacked dock (XP bar + optional Boss HP bar)
    this.topCenterDock = document.createElement('div');
    this.topCenterDock.id = 'top-center-dock';

    // Top-center XP, countdown timer & build HUD
    this.xpHud = document.createElement('div');
    this.xpHud.id = 'xp-hud';

    const xpRow = document.createElement('div');
    xpRow.className = 'xp-hud-row';
    this.xpLevelText = document.createElement('span');
    this.xpLevelText.className = 'xp-level';
    this.xpLevelText.textContent = 'LV 1';
    this.timerText = document.createElement('span');
    this.timerText.className = 'hud-timer';
    this.timerText.textContent = '10:00';
    this.fogBadgeEl = document.createElement('span');
    this.fogBadgeEl.className = 'fog-badge';
    this.fogBadgeEl.textContent = 'KABUT TEBAL';
    this.xpValueText = document.createElement('span');
    this.xpValueText.className = 'xp-value';
    this.xpValueText.textContent = '0 / 10 XP';
    xpRow.appendChild(this.xpLevelText);
    xpRow.appendChild(this.timerText);
    xpRow.appendChild(this.fogBadgeEl);
    xpRow.appendChild(this.xpValueText);

    const xpTrack = document.createElement('div');
    xpTrack.className = 'xp-bar-track';
    this.xpFill = document.createElement('div');
    this.xpFill.className = 'xp-bar-fill';
    this.xpFill.style.width = '0%';
    xpTrack.appendChild(this.xpFill);

    this.xpHud.appendChild(xpRow);
    this.xpHud.appendChild(xpTrack);
    this.topCenterDock.appendChild(this.xpHud);

    // Boss HP bar (stacked cleanly beneath XP HUD)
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
    this.topCenterDock.appendChild(this.bossHud);

    this.poiToastEl = document.createElement('div');
    this.poiToastEl.id = 'poi-toast-banner';
    this.topCenterDock.appendChild(this.poiToastEl);
    this.noticeToastEl = document.createElement('div');
    this.noticeToastEl.id = 'sys-notice-toast';
    this.topCenterDock.appendChild(this.noticeToastEl);
    container.appendChild(this.topCenterDock);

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

    const headerRight = document.createElement('div');
    headerRight.className = 'drive-hud-actions';

    this.killBadgeEl = document.createElement('span');
    this.killBadgeEl.className = 'kill-badge';
    this.killBadgeEl.textContent = '☠ 0';

    this.pauseButton = document.createElement('button');
    this.pauseButton.type = 'button';
    this.pauseButton.className = 'hud-pause-btn';
    this.pauseButton.title = 'Jeda (Esc)';
    this.pauseButton.textContent = 'II';
    this.onPausePointerDownBound = (event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    this.onPauseClickBound = () => {
      onPause();
      this.pauseButton.blur();
    };
    this.pauseButton.addEventListener('pointerdown', this.onPausePointerDownBound);
    this.pauseButton.addEventListener('click', this.onPauseClickBound);

    this.fsButton = document.createElement('button');
    this.fsButton.type = 'button';
    this.fsButton.className = 'hud-fs-btn';
    this.onFsClickBound = () => {
      void toggleFullscreen();
      this.fsButton.blur();
    };
    this.fsButton.addEventListener('pointerdown', this.onPausePointerDownBound);
    this.fsButton.addEventListener('click', this.onFsClickBound);
    this.fsButton.style.display = isFullscreenSupported() ? '' : 'none';
    this.syncFsButton(isFullscreenActive());
    this.unsubscribeFs = onFullscreenChange((active) => this.syncFsButton(active));

    headerRight.appendChild(this.killBadgeEl);
    headerRight.appendChild(this.fsButton);
    headerRight.appendChild(this.pauseButton);

    headerRow.appendChild(titleLeft);
    headerRow.appendChild(headerRight);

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
      'WASD: Setir · Klik: Tembak · R: Reload · Spasi: Boost · T: Auto · Esc: Jeda';
    container.appendChild(this.hint);

    // Co-op Teammate Status Panel (visible only when >1 vehicle)
    this.teamHudEl = document.createElement('div');
    this.teamHudEl.id = 'team-hud';
    container.appendChild(this.teamHudEl);

    // Co-op Local Downed / Being Revived Banner
    this.downedBannerEl = document.createElement('div');
    this.downedBannerEl.id = 'downed-banner';
    this.downedTitleEl = document.createElement('div');
    this.downedTitleEl.className = 'downed-title';
    const dTrack = document.createElement('div');
    dTrack.className = 'downed-progress-track';
    this.downedFillEl = document.createElement('div');
    this.downedFillEl.className = 'downed-progress-fill';
    dTrack.appendChild(this.downedFillEl);
    this.downedBannerEl.appendChild(this.downedTitleEl);
    this.downedBannerEl.appendChild(dTrack);
    container.appendChild(this.downedBannerEl);
  }

  public showNotice(text: string, durationSec = 4.5): void {
    this.noticeText = text;
    this.noticeTimer = durationSec;
  }

  public tickNotice(dt: number): void {
    if (this.noticeTimer > 0) {
      this.noticeTimer = Math.max(0, this.noticeTimer - dt);
    }
    const visible = this.noticeTimer > 0 && this.noticeText.length > 0;
    if (visible !== this.lastNoticeVisible) {
      this.lastNoticeVisible = visible;
      this.noticeToastEl.classList.toggle('is-visible', visible);
    }
    if (visible && this.noticeText !== this.lastNoticeText) {
      this.lastNoticeText = this.noticeText;
      this.noticeToastEl.textContent = this.noticeText;
    }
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

    const surfaceState = vehicle.inRiver
      ? 'river'
      : vehicle.inMud
        ? 'mud'
        : '';
    if (surfaceState !== this.lastSurfaceState) {
      this.lastSurfaceState = surfaceState;
      this.mudBadgeEl.classList.toggle('is-visible', surfaceState !== '');
      this.mudBadgeEl.classList.toggle('is-river', surfaceState === 'river');
      this.mudBadgeEl.textContent =
        surfaceState === 'river' ? 'SUNGAI' : 'LUMPUR';
    }

    const diffCfg = DIFFICULTIES[state.difficulty];
    const diffLabel = diffCfg.label.toUpperCase();
    let timerTextStr: string;
    let timerClass: string;
    let timerTitle: string;
    let timerKey: string;
    if (state.isEndless) {
      const elapsedFloor = Math.floor(state.elapsedTime);
      timerTextStr = `∞ ${formatTimeMMSS(elapsedFloor, 'floor')} · G${state.endlessWave}`;
      timerClass = 'hud-timer is-endless';
      timerTitle = `Mode Tanpa Batas · Gelombang ${state.endlessWave} · Kesulitan: ${diffLabel}`;
      timerKey = `endless:${elapsedFloor}:${state.endlessWave}:${diffLabel}`;
    } else {
      const remainingCeil = Math.min(
        state.targetDurationSec,
        Math.ceil(Math.max(0, state.targetDurationSec - state.elapsedTime)),
      );
      const timerUrgency =
        remainingCeil <= 30 ? 'is-critical' : remainingCeil <= 60 ? 'is-warn' : '';
      timerTextStr = formatTimeMMSS(remainingCeil, 'floor');
      timerClass = `hud-timer ${timerUrgency}`.trim();
      timerTitle = `Kesulitan: ${diffLabel}`;
      timerKey = `${remainingCeil}:${diffLabel}:${timerUrgency}`;
    }
    if (timerKey !== this.lastTimerKey) {
      this.lastTimerKey = timerKey;
      this.timerText.textContent = timerTextStr;
      this.timerText.title = timerTitle;
      this.timerText.className = timerClass;
    }

    const fogSpan = Math.max(1, diffCfg.fogRampEndSec - diffCfg.fogRampStartSec);
    const fogRaw = (state.elapsedTime - diffCfg.fogRampStartSec) / fogSpan;
    const fogAlert =
      state.phase === 'playing' &&
      diffCfg.fogMaxDensity >= 0.028 &&
      fogRaw >= 0.45;
    if (fogAlert !== this.lastFogAlert) {
      this.lastFogAlert = fogAlert;
      this.fogBadgeEl.classList.toggle('is-visible', fogAlert);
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
        this.bossNameText.textContent =
          boss.typeId === 'buto_ijo'
            ? boss.enraged
              ? '★ BOSS AKHIR: BUTO IJO (MENGAMUK!) ★'
              : '★ BOSS AKHIR: BUTO IJO ★'
            : boss.enraged
              ? `◆ ${bCfg.name.toUpperCase()} (MENGAMUK!) ◆`
              : `◆ ${bCfg.name.toUpperCase()} ◆`;
        this.bossHpText.textContent = `${hpCeil}/${boss.maxHp}`;
        this.bossHpFill.style.width = `${bPct}%`;
      }
    } else if (this.lastBossKey !== '') {
      this.lastBossKey = '';
      this.bossHud.classList.remove('is-visible');
    }

    const poiToastKey =
      state.poiBannerTimer > 0 && state.poiBannerText
        ? `${state.poiBannerKind}:${state.poiBannerText}`
        : '';
    if (poiToastKey !== this.lastPoiToastKey) {
      this.lastPoiToastKey = poiToastKey;
      if (poiToastKey) {
        this.poiToastEl.textContent = state.poiBannerText;
        this.poiToastEl.className = `is-visible is-${state.poiBannerKind}`;
      } else {
        this.poiToastEl.className = '';
      }
    }

    const hpRounded = Math.ceil(vehicle.hp);
    const hpText =
      vehicle.healFlashTimer > 0
        ? `+HP BUFF! ${hpRounded}/${vehicle.maxHp}`
        : `${hpRounded}/${vehicle.maxHp}`;
    if (hpText !== this.lastHpText) {
      this.lastHpText = hpText;
      this.hpStatus.textContent = hpText;
    }

    const hpRatio =
      vehicle.maxHp > 0 ? Math.max(0, Math.min(1, vehicle.hp / vehicle.maxHp)) : 0;
    const hpPercent = Math.round(hpRatio * 100);
    const hpClass =
      vehicle.healFlashTimer > 0
        ? 'is-heal'
        : vehicle.hitFlashTimer > 0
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

    // Co-op Teammate Status Panel & Downed Revive Banner
    const isCoop = state.vehicles.length > 1 && state.phase === 'playing';
    if (!isCoop) {
      if (this.lastTeamKey !== '') {
        this.lastTeamKey = '';
        this.teamHudEl.classList.remove('is-visible');
      }
      if (this.lastDownedKey !== '') {
        this.lastDownedKey = '';
        this.downedBannerEl.classList.remove('is-visible');
      }
      return;
    }

    let teamKey = '';
    for (let i = 0; i < state.vehicles.length; i += 1) {
      const mate = state.vehicles[i];
      if (mate.id === vehicle.id) continue;
      const pct = mate.maxHp > 0 ? Math.round((mate.hp / mate.maxHp) * 100) : 0;
      const revPct = Math.round(mate.reviveProgress * 100);
      const discSec = Math.ceil(mate.disconnectTimer);
      teamKey += `${mate.id}:${mate.displayName ?? ''}:${pct}:${mate.destroyed ? 1 : 0}:${mate.beingRevived ? 1 : 0}:${revPct}:${mate.disconnected ? 1 : 0}:${discSec}|`;
    }
    if (teamKey !== this.lastTeamKey) {
      this.lastTeamKey = teamKey;
      this.teamHudEl.textContent = '';
      this.teamHudEl.classList.add('is-visible');
      for (let i = 0; i < state.vehicles.length; i += 1) {
        const mate = state.vehicles[i];
        if (mate.id === vehicle.id) continue;
        const row = document.createElement('div');
        row.className = `team-row${mate.destroyed ? ' is-downed' : mate.disconnected ? ' is-disconnected' : ''}`;
        const pct =
          mate.maxHp > 0
            ? Math.max(0, Math.min(100, Math.round((mate.hp / mate.maxHp) * 100)))
            : 0;
        const revPct = Math.round(mate.reviveProgress * 100);
        const top = document.createElement('div');
        top.className = 'team-row-top';
        const nameEl = document.createElement('span');
        nameEl.className = 'team-name';
        nameEl.textContent = (mate.displayName ?? 'REKAN').toUpperCase();
        const statusEl = document.createElement('span');
        statusEl.className = `team-state${
          mate.destroyed
            ? mate.beingRevived
              ? ' is-reviving'
              : ' is-down'
            : mate.disconnected
              ? ' is-autopilot'
              : ''
        }`;
        statusEl.textContent = mate.destroyed
          ? mate.beingRevived
            ? `REVIVE ${revPct}%`
            : 'HANCUR'
          : mate.disconnected
            ? `AUTO ${Math.ceil(mate.disconnectTimer)}s`
            : `${pct}%`;
        top.appendChild(nameEl);
        top.appendChild(statusEl);
        const bar = document.createElement('div');
        bar.className = 'team-hp-track';
        const fill = document.createElement('div');
        fill.className = `team-hp-fill${mate.destroyed ? ' is-revive' : ''}`;
        fill.style.width = `${mate.destroyed ? revPct : pct}%`;
        bar.appendChild(fill);
        row.appendChild(top);
        row.appendChild(bar);
        this.teamHudEl.appendChild(row);
      }
    }

    const revPct = Math.round(vehicle.reviveProgress * 100);
    const downedKey = vehicle.destroyed
      ? `1:${vehicle.beingRevived ? 1 : 0}:${revPct}`
      : '0';
    if (downedKey !== this.lastDownedKey) {
      this.lastDownedKey = downedKey;
      this.downedBannerEl.classList.toggle('is-visible', vehicle.destroyed);
      if (vehicle.destroyed) {
        this.downedTitleEl.textContent = vehicle.beingRevived
          ? `SEDANG DI-REVIVE... ${revPct}%`
          : 'KENDARAAN HANCUR — TUNGGU REKAN (3 DTK)';
        this.downedFillEl.style.width = `${revPct}%`;
      }
    }
  }

  private syncFsButton(active: boolean): void {
    this.fsButton.innerHTML = active ? FS_EXIT_ICON : FS_ENTER_ICON;
    this.fsButton.title = active ? 'Keluar Layar Penuh' : 'Layar Penuh';
    this.fsButton.setAttribute(
      'aria-label',
      active ? 'Keluar Layar Penuh' : 'Layar Penuh',
    );
    this.fsButton.classList.toggle('is-active', active);
  }

  public dispose(): void {
    this.unsubscribeFs();
    this.fsButton.removeEventListener('pointerdown', this.onPausePointerDownBound);
    this.fsButton.removeEventListener('click', this.onFsClickBound);
    this.pauseButton.removeEventListener('pointerdown', this.onPausePointerDownBound);
    this.pauseButton.removeEventListener('click', this.onPauseClickBound);
    this.topCenterDock.remove();
    this.teamHudEl.remove();
    this.downedBannerEl.remove();
    this.element.remove();
    this.hint.remove();
  }
}
