import './style.css';
import type { DifficultyId } from './data/gameConfig';
import {
  QUALITY_META,
  QUALITY_ORDER,
  loadSettings,
  saveSettings,
  type JoystickScale,
  type QualityPreset,
} from './data/settings';
import { VEHICLES, type VehicleTypeId } from './data/vehicles';
import type { PrimaryWeaponId } from './data/weapons';
import { InputManager } from './input/inputManager';
import { ConvoyClient, loadReconnectSession } from './net/convoyClient';
import { CoopSpikeClient } from './net/coopSpikeClient';
import { AutoToggle } from './render/autoToggle';
import { DriveHud } from './render/driveHud';
import { EdgeIndicators } from './render/edgeIndicators';
import { FpsCounter } from './render/fpsCounter';
import { GameRenderer } from './render/gameRenderer';
import { GpuWarning } from './render/gpuWarning';
import { LevelUpModal } from './render/levelUpModal';
import { LobbyOverlay } from './render/lobbyOverlay';
import { MenuOverlay } from './render/menuOverlay';
import { SoundSystem } from './render/soundSystem';
import { StressControls } from './render/stressControls';
import type { Vec2, VehicleState } from './simulation/types';
import {
  chooseLevelUpUpgrade,
  createSimulationState,
  createVehicle,
  rerollLevelUpChoices,
  resetPrototypeRun,
  setGamePhase,
  setSelectedVehicleType,
  setSelectedWeaponId,
  setTargetEnemyCount,
  spawnMiniBossNow,
  startRun,
  stepSimulation,
  togglePauseRun,
} from './simulation/world';

const container = document.getElementById('app');
if (!container) {
  throw new Error('Elemen #app tidak ditemukan.');
}

const state = createSimulationState();
let appMode: 'solo' | 'coop-spike' | 'convoy' = 'solo';
let localVehicleId = state.vehicles[0]?.id ?? 'local-1';
container.dataset.phase = state.phase;
container.dataset.mode = appMode;

const coopClient = new CoopSpikeClient();
const convoyClient = new ConvoyClient();

// Compact top-center banner visible only in Mabar Spike mode
const coopBanner = document.createElement('div');
coopBanner.id = 'coop-spike-banner';
const coopDot = document.createElement('span');
coopDot.className = 'coop-spike-dot';
const coopBannerText = document.createElement('span');
coopBannerText.textContent = 'MABAR SPIKE · 1 PEMAIN';
const coopLeaveBtn = document.createElement('button');
coopLeaveBtn.type = 'button';
coopLeaveBtn.className = 'coop-spike-leave-btn';
coopLeaveBtn.textContent = 'KELUAR';
coopBanner.appendChild(coopDot);
coopBanner.appendChild(coopBannerText);
coopBanner.appendChild(coopLeaveBtn);
container.appendChild(coopBanner);

const gameRenderer = new GameRenderer(container);
const rendererInfo = gameRenderer.getRendererInfo();
const isSoftwareGpu =
  /swiftshader|llvmpipe|softpipe|microsoft basic render|software/i.test(
    rendererInfo,
  );
const settings = loadSettings(isSoftwareGpu);
gameRenderer.setQualityPreset(settings.quality);
container.dataset.quality = settings.quality;

const fpsCounter = new FpsCounter(container);
const soundSystem = new SoundSystem();
if (!settings.audioEnabled && !soundSystem.isMuted()) {
  soundSystem.toggleMuted();
}
let stressControls: StressControls | null = null;
let menuOverlay: MenuOverlay | null = null;
let lobbyOverlay: LobbyOverlay | null = null;
let inputManager: InputManager | null = null;
let driveHudRef: DriveHud | null = null;
let coopConnecting = false;
let lastCoopBannerKey = '';

// Auto-FPS downgrade watchdog state
let emaFps = 60;
let fpsWarmupTimer = 4.0;
let fpsLowDuration = 0;

function resetFpsWatchdog(warmupSec = 4.0): void {
  fpsWarmupTimer = warmupSec;
  fpsLowDuration = 0;
}

function applyQualityPreset(
  preset: QualityPreset,
  options?: { persist?: boolean; resetWatchdog?: boolean; notice?: string },
): void {
  settings.quality = preset;
  gameRenderer.setQualityPreset(preset);
  container!.dataset.quality = preset;
  stressControls?.setQualityPreset(preset);
  menuOverlay?.setQualityPreset(preset);
  if (options?.persist !== false) {
    saveSettings(settings);
  }
  if (options?.resetWatchdog !== false) {
    resetFpsWatchdog(6.0);
  }
  if (options?.notice) {
    driveHudRef?.showNotice(options.notice, 5.0);
  }
}

function findLocalVehicle(): VehicleState | undefined {
  return (
    state.vehicles.find((v) => v.id === localVehicleId) ?? state.vehicles[0]
  );
}

function restoreSoloState(errorMsg?: string): void {
  const chosenVehicle = menuOverlay?.getSelectedVehicle() ?? state.selectedVehicleType;
  const chosenWeapon = menuOverlay?.getSelectedWeapon() ?? state.selectedWeaponId;
  appMode = 'solo';
  localVehicleId = 'local-1';
  container!.dataset.mode = appMode;
  state.vehicles = [createVehicle('local-1', chosenVehicle, 0, 0, chosenWeapon)];
  state.selectedVehicleType = chosenVehicle;
  state.selectedWeaponId = chosenWeapon;
  inputManager?.setLocalVehicleId('local-1');
  gameRenderer.setFocusVehicleId(null);
  resetPrototypeRun(state);
  setGamePhase(state, 'menu');
  stressControls?.setActiveCount(state.targetEnemyCount);
  lastCoopBannerKey = '';
  if (errorMsg) {
    driveHudRef?.showNotice(errorMsg, 5.0);
  }
}

const handleLeaveOnline = () => {
  soundSystem.playUiClick();
  void coopClient.disconnect();
  void convoyClient.disconnect();
  lobbyOverlay?.close();
  restoreSoloState();
};
coopLeaveBtn.addEventListener('click', () => {
  handleLeaveOnline();
  coopLeaveBtn.blur();
});

const convoyCallbacks = {
  onLobbyState: (lobby: Parameters<LobbyOverlay['setLobbyState']>[0]) => {
    lobbyOverlay?.setLobbyState(lobby);
  },
  onLobbyError: (message: string) => {
    lobbyOverlay?.setStatus(message, true);
  },
  onMatchStarted: () => {
    const sid = convoyClient.getSessionId();
    if (!sid) return;
    lobbyOverlay?.close();
    appMode = 'convoy';
    localVehicleId = sid;
    container!.dataset.mode = appMode;
    resetPrototypeRun(state);
    state.vehicles = [];
    for (let i = 0; i < state.enemies.length; i += 1) {
      state.enemies[i].active = false;
    }
    state.activeEnemyCount = 0;
    state.isPausedForLevelUp = false;
    setGamePhase(state, 'playing');
    inputManager?.setLocalVehicleId(sid);
    gameRenderer.setFocusVehicleId(sid);
    lastCoopBannerKey = '';
    resetFpsWatchdog(4.0);
  },
  onDrop: () => {
    driveHudRef?.showNotice(
      'Koneksi terputus — menyambung ulang (auto-pilot kebal 60 dtk)...',
      60,
    );
  },
  onReconnect: () => {
    driveHudRef?.showNotice('Kembali terhubung ke Konvoi!', 3.0);
  },
  onDisconnect: (reason: string) => {
    if (appMode === 'convoy') {
      restoreSoloState(reason);
    } else if (lobbyOverlay?.getIsOpen()) {
      lobbyOverlay.setLobbyState(null);
      lobbyOverlay.setStatus(reason, true);
    }
  },
};

const handleOpenLobby = (prefillCode?: string) => {
  soundSystem.unlock();
  soundSystem.playUiClick();
  lobbyOverlay?.open({
    vehicleType: menuOverlay?.getSelectedVehicle() ?? state.selectedVehicleType,
    weaponId: menuOverlay?.getSelectedWeapon() ?? state.selectedWeaponId,
    difficulty: menuOverlay?.getSelectedDifficulty() ?? state.difficulty,
    durationMinutes: menuOverlay?.getSelectedDuration() ?? 10,
    prefillCode,
  });
};

const handleStartCoopSpike = async () => {
  if (coopConnecting) {
    return;
  }
  soundSystem.unlock();
  soundSystem.playUiClick();
  coopConnecting = true;

  try {
    const vehicleType = menuOverlay?.getSelectedVehicle() ?? state.selectedVehicleType;
    const sessionId = await coopClient.connect((reason) => {
      if (appMode === 'coop-spike') {
        restoreSoloState(reason);
      }
    }, vehicleType);
    appMode = 'coop-spike';
    localVehicleId = sessionId;
    container!.dataset.mode = appMode;
    state.vehicles = [];
    for (let i = 0; i < state.enemies.length; i += 1) {
      state.enemies[i].active = false;
    }
    state.activeEnemyCount = 0;
    state.isPausedForLevelUp = false;
    setGamePhase(state, 'playing');
    inputManager?.setLocalVehicleId(sessionId);
    gameRenderer.setFocusVehicleId(sessionId);
    lastCoopBannerKey = '';
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : 'Gagal terhubung ke server mabar.';
    driveHudRef?.showNotice(msg, 5.0);
  } finally {
    coopConnecting = false;
  }
};

const handleToggleAudio = () => {
  const enabled = soundSystem.toggleMuted();
  settings.audioEnabled = enabled;
  saveSettings(settings);
  stressControls?.setAudioEnabled(enabled);
  menuOverlay?.setAudioEnabled(enabled);
  if (enabled) {
    soundSystem.unlock();
    soundSystem.playUiClick();
  }
  return enabled;
};
const handleSelectQuality = (preset: QualityPreset) => {
  applyQualityPreset(preset, { persist: true, resetWatchdog: true });
  soundSystem.playUiClick();
};
const handleCycleQuality = (): QualityPreset => {
  const curIdx = QUALITY_ORDER.indexOf(settings.quality);
  const next = QUALITY_ORDER[(curIdx + 1) % QUALITY_ORDER.length];
  applyQualityPreset(next, { persist: true, resetWatchdog: true });
  soundSystem.playUiClick();
  return next;
};
const handleToggleAutoQuality = (): boolean => {
  settings.autoQuality = !settings.autoQuality;
  saveSettings(settings);
  resetFpsWatchdog(4.0);
  return settings.autoQuality;
};
const handleSelectJoystickScale = (scale: JoystickScale) => {
  settings.joystickScale = scale;
  saveSettings(settings);
  inputManager?.setJoystickScale(scale);
  soundSystem.playUiClick();
};
const handleStart = (
  difficulty: DifficultyId,
  durationMinutes: number,
  vehicleType: VehicleTypeId,
  weaponId: PrimaryWeaponId,
) => {
  soundSystem.unlock();
  soundSystem.playUiClick();
  if (appMode !== 'solo') {
    void coopClient.disconnect();
    void convoyClient.disconnect();
    restoreSoloState();
  }
  lobbyOverlay?.close();
  startRun(state, difficulty, durationMinutes, vehicleType, weaponId);
  resetFpsWatchdog(4.0);
  stressControls?.setActiveCount(state.targetEnemyCount);
};
const handleRestart = () => {
  soundSystem.unlock();
  soundSystem.playUiClick();
  if (appMode === 'convoy') {
    void convoyClient.disconnect();
    restoreSoloState();
    handleOpenLobby();
    return;
  }
  if (appMode !== 'solo') {
    return;
  }
  resetPrototypeRun(state);
  resetFpsWatchdog(4.0);
  stressControls?.setActiveCount(state.targetEnemyCount);
};
const handleTogglePause = () => {
  if (appMode !== 'solo') {
    handleLeaveOnline();
    return;
  }
  soundSystem.playUiClick();
  togglePauseRun(state);
  if (state.phase === 'playing') {
    resetFpsWatchdog(4.0);
  }
};
const handleReturnToMenu = () => {
  soundSystem.playUiClick();
  if (appMode !== 'solo') {
    void coopClient.disconnect();
    void convoyClient.disconnect();
    restoreSoloState();
    return;
  }
  resetPrototypeRun(state);
  setGamePhase(state, 'menu');
  stressControls?.setActiveCount(state.targetEnemyCount);
};

const driveHud = new DriveHud(container, handleTogglePause);
driveHudRef = driveHud;
const edgeIndicators = new EdgeIndicators(container);
const projectWorld = (
  x: number,
  y: number,
  z: number,
  out: { x: number; y: number; inFront: boolean; width: number; height: number },
) => gameRenderer.projectWorldToScreen(x, y, z, out);
menuOverlay = new MenuOverlay(
  container,
  {
    onStart: handleStart,
    onSelectVehicle: (vehicleType) => {
      soundSystem.playUiClick();
      setSelectedVehicleType(state, vehicleType);
    },
    onSelectWeapon: (weaponId) => {
      soundSystem.playUiClick();
      setSelectedWeaponId(state, weaponId);
    },
    onOpenLobby: () => handleOpenLobby(),
    onResume: () => {
      if (state.phase === 'paused') {
        soundSystem.playUiClick();
        setGamePhase(state, 'playing');
        resetFpsWatchdog(4.0);
      }
    },
    onRestart: handleRestart,
    onReturnToMenu: handleReturnToMenu,
    onSelectQuality: handleSelectQuality,
    onToggleAutoQuality: handleToggleAutoQuality,
    onSelectJoystickScale: handleSelectJoystickScale,
    onToggleAudio: handleToggleAudio,
    onUiClick: () => soundSystem.playUiClick(),
  },
  settings,
);
menuOverlay.update(state);
lobbyOverlay = new LobbyOverlay(container, {
  onCreateRoom: async (opts) => {
    const sid = await convoyClient.createRoom(opts, convoyCallbacks);
    lobbyOverlay?.setLocalSessionId(sid);
    const snap = convoyClient.getLobbyState();
    if (snap) {
      lobbyOverlay?.setLobbyState(snap);
    }
  },
  onJoinRoom: async (opts) => {
    const sid = await convoyClient.joinByCode(opts.code, opts, convoyCallbacks);
    lobbyOverlay?.setLocalSessionId(sid);
    const snap = convoyClient.getLobbyState();
    if (snap) {
      lobbyOverlay?.setLobbyState(snap);
    }
  },
  onUpdatePlayer: (patch) => convoyClient.updatePlayer(patch),
  onUpdateSettings: (patch) => convoyClient.updateSettings(patch),
  onStartMatch: () => convoyClient.startMatch(),
  onLeaveRoom: () => {
    void convoyClient.disconnect();
    lobbyOverlay?.setLobbyState(null);
    lobbyOverlay?.setStatus(null);
  },
  onClose: () => {
    lobbyOverlay?.close();
  },
  onUiClick: () => soundSystem.playUiClick(),
});
new GpuWarning(container, rendererInfo);

let autoToggle: AutoToggle | null = null;
inputManager = new InputManager(
  state.vehicles.map((vehicle) => vehicle.id),
  container,
  (enabled) => {
    autoToggle?.setAutoMode(enabled);
  },
);
inputManager.setJoystickScale(settings.joystickScale);
autoToggle = new AutoToggle(container, inputManager.getAutoMode(), () =>
  inputManager!.toggleAutoMode(),
);
stressControls = new StressControls(
  container,
  state.targetEnemyCount,
  settings.quality,
  !soundSystem.isMuted(),
  (count) => setTargetEnemyCount(state, count),
  () => {
    spawnMiniBossNow(state);
  },
  handleCycleQuality,
  handleToggleAudio,
  handleRestart,
);
const levelUpModal = new LevelUpModal(
  container,
  (idx) => {
    soundSystem.playUiClick();
    if (appMode === 'convoy') {
      convoyClient.chooseUpgrade(idx);
    } else {
      chooseLevelUpUpgrade(state, idx);
    }
  },
  () => {
    soundSystem.playUiClick();
    if (appMode === 'convoy') {
      convoyClient.rerollUpgrade();
    } else {
      rerollLevelUpChoices(state);
    }
  },
);

window.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }
  if (event.code === 'Escape' || event.code === 'KeyP') {
    if (lobbyOverlay?.getIsOpen() && event.code === 'Escape') {
      event.preventDefault();
      if (convoyClient.isConnected()) {
        void convoyClient.disconnect();
      }
      lobbyOverlay.close();
      return;
    }
    if (state.phase === 'playing' || state.phase === 'paused') {
      event.preventDefault();
      handleTogglePause();
    }
  } else if (event.code === 'Enter') {
    if (
      document.activeElement instanceof HTMLButtonElement ||
      document.activeElement instanceof HTMLInputElement ||
      lobbyOverlay?.getIsOpen()
    ) {
      return;
    }
    if (state.phase === 'menu' && menuOverlay) {
      event.preventDefault();
      handleStart(
        menuOverlay.getSelectedDifficulty(),
        menuOverlay.getSelectedDuration(),
        menuOverlay.getSelectedVehicle(),
        menuOverlay.getSelectedWeapon(),
      );
    } else if (
      appMode === 'solo' &&
      (state.phase === 'victory' || state.phase === 'defeat')
    ) {
      event.preventDefault();
      handleRestart();
    }
  }
});

// Auto-reconnect on reload if an active 60s Convoy session token exists
const urlParams = new URLSearchParams(window.location.search);
const savedReconnect = loadReconnectSession();
if (savedReconnect) {
  driveHudRef?.showNotice('Menyambung ulang ke room Konvoi...', 6);
  void convoyClient
    .reconnect(savedReconnect.token, convoyCallbacks)
    .then(() => {
      driveHudRef?.showNotice('Kembali terhubung ke Konvoi!', 3.0);
    })
    .catch(() => {
      // Session expired or room ended — stay cleanly on Main Menu
    });
} else {
  const inviteRoomCode = urlParams.get('room');
  if (inviteRoomCode && inviteRoomCode.trim().length > 0) {
    handleOpenLobby(inviteRoomCode);
  } else if (urlParams.get('mabar') === '1') {
    void handleStartCoopSpike();
  }
}

const projectAim = (clientX: number, clientY: number, out: Vec2): boolean =>
  gameRenderer.screenToAimPlane(clientX, clientY, out);

let lastTime = performance.now();
let lastPhase = state.phase;
let rafId = 0;
let unloading = false;

window.addEventListener('pagehide', () => {
  if (unloading) return;
  unloading = true;
  cancelAnimationFrame(rafId);
  void coopClient.disconnect();
  // During an active Convoy match, skip consented leave so the server
  // keeps the seat reserved with invulnerable auto-pilot for 60s on reload
  if (!(appMode === 'convoy' && state.phase === 'playing')) {
    void convoyClient.disconnect();
  }
  lobbyOverlay?.dispose();
  menuOverlay?.dispose();
  levelUpModal.dispose();
  driveHud.dispose();
  edgeIndicators.dispose();
  inputManager?.dispose();
  soundSystem.dispose();
  gameRenderer.dispose();
});

function loop(now: number): void {
  if (unloading) {
    return;
  }
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  const isSimFrozen = state.phase !== 'playing' || state.isPausedForLevelUp;
  inputManager!.setPaused(isSimFrozen);

  const primary = findLocalVehicle();
  if (primary && !isSimFrozen) {
    inputManager!.update(primary.position, projectAim, dt);
  }

  if (appMode === 'convoy') {
    const cmd = inputManager!.getCommands()[0];
    if (cmd && !isSimFrozen) {
      convoyClient.sendInput(cmd, dt);
    }
    convoyClient.applyToSimulationState(state, dt);

    const playerCount = convoyClient.getPlayerCount();
    const roomCode = convoyClient.getRoomCode();
    const bannerKey = `convoy:${roomCode}:${playerCount}`;
    if (bannerKey !== lastCoopBannerKey) {
      lastCoopBannerKey = bannerKey;
      coopBannerText.textContent = `KONVOI · KODE ${roomCode} · ${playerCount}/4`;
    }
  } else if (appMode === 'coop-spike') {
    const cmd = inputManager!.getCommands()[0];
    if (cmd && !isSimFrozen) {
      coopClient.sendInput(cmd, dt);
    }
    coopClient.applyToSimulationState(state, dt);

    const playerCount = coopClient.getPlayerCount();
    const roomId = coopClient.getRoomId();
    const bannerKey = `${roomId}:${playerCount}`;
    if (bannerKey !== lastCoopBannerKey) {
      lastCoopBannerKey = bannerKey;
      coopBannerText.textContent = `MABAR SPIKE · ${playerCount}/4 PEMAIN · ROOM ${roomId}`;
    }
  } else {
    stepSimulation(state, inputManager!.getCommands(), dt);
  }

  soundSystem.updateFromState(state, appMode !== 'solo' ? localVehicleId : null);

  if (state.phase !== lastPhase) {
    lastPhase = state.phase;
    container!.dataset.phase = state.phase;
  }

  // Keep subtle ambient animation running on the main menu (dt for fireflies/fog)
  const renderDt =
    state.phase === 'menu' ? dt * 0.65 : isSimFrozen ? 0 : dt;
  gameRenderer.render(state, renderDt, inputManager!.getAimWorldPoint());
  fpsCounter.update(
    rawDt,
    gameRenderer.getDrawCalls(),
    appMode === 'convoy'
      ? convoyClient.getPlayerCount()
      : appMode === 'coop-spike'
        ? coopClient.getPlayerCount()
        : state.activeEnemyCount,
  );
  driveHud.tickNotice(rawDt > 0 && rawDt < 0.25 ? rawDt : 0);

  // Automatic FPS < 28 quality step-down watchdog
  if (
    state.phase === 'playing' &&
    !state.isPausedForLevelUp &&
    rawDt > 0.001 &&
    rawDt < 0.25
  ) {
    emaFps = emaFps * 0.92 + (1 / rawDt) * 0.08;
    if (fpsWarmupTimer > 0) {
      fpsWarmupTimer = Math.max(0, fpsWarmupTimer - rawDt);
    } else if (settings.autoQuality && settings.quality !== 'rendah') {
      if (emaFps < 28) {
        fpsLowDuration += rawDt;
        if (fpsLowDuration >= 4.5) {
          const nextQuality: QualityPreset =
            settings.quality === 'tinggi' ? 'sedang' : 'rendah';
          applyQualityPreset(nextQuality, {
            persist: true,
            resetWatchdog: true,
            notice: `Auto-FPS: Grafik diturunkan ke ${QUALITY_META[nextQuality].label} agar tetap lancar.`,
          });
        }
      } else {
        fpsLowDuration = Math.max(0, fpsLowDuration - rawDt * 1.5);
      }
    }
  }
  levelUpModal.update(state, localVehicleId);
  edgeIndicators.update(state, localVehicleId, projectWorld);
  menuOverlay?.update(state, localVehicleId);

  const hudVehicle = findLocalVehicle();
  if (hudVehicle) {
    const config = VEHICLES[hudVehicle.typeId];
    const cooldownRatio =
      config.boostCooldown > 0
        ? Math.max(0, Math.min(1, hudVehicle.boostCooldown / config.boostCooldown))
        : 0;
    const ammoRatio =
      hudVehicle.maxAmmo > 0 ? hudVehicle.ammo / hudVehicle.maxAmmo : 0;

    driveHud.update(hudVehicle, state);
    inputManager!.syncHudFeedback(
      hudVehicle.isBoosting,
      cooldownRatio,
      hudVehicle.reloadRemaining > 0,
      ammoRatio,
      hudVehicle.autoMode,
    );
  }

  if (!unloading) {
    rafId = requestAnimationFrame(loop);
  }
}

rafId = requestAnimationFrame(loop);
