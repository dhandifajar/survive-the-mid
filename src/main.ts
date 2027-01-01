import './style.css';
import type { DifficultyId } from './data/gameConfig';
import { VEHICLES } from './data/vehicles';
import { InputManager } from './input/inputManager';
import { AutoToggle } from './render/autoToggle';
import { DriveHud } from './render/driveHud';
import { FpsCounter } from './render/fpsCounter';
import { GameRenderer } from './render/gameRenderer';
import { GpuWarning } from './render/gpuWarning';
import { LevelUpModal } from './render/levelUpModal';
import { MenuOverlay } from './render/menuOverlay';
import { SoundSystem } from './render/soundSystem';
import { StressControls } from './render/stressControls';
import type { Vec2 } from './simulation/types';
import {
  chooseLevelUpUpgrade,
  createSimulationState,
  rerollLevelUpChoices,
  resetPrototypeRun,
  setGamePhase,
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
container.dataset.phase = state.phase;

const gameRenderer = new GameRenderer(container);
const rendererInfo = gameRenderer.getRendererInfo();
const isSoftwareGpu =
  /swiftshader|llvmpipe|softpipe|microsoft basic render|software/i.test(
    rendererInfo,
  );
if (isSoftwareGpu) {
  gameRenderer.setHighVfx(false);
}

const fpsCounter = new FpsCounter(container);
const soundSystem = new SoundSystem();
let stressControls: StressControls | null = null;
let menuOverlay: MenuOverlay | null = null;

const handleToggleAudio = () => {
  const enabled = soundSystem.toggleMuted();
  stressControls?.setAudioEnabled(enabled);
  menuOverlay?.setAudioEnabled(enabled);
  if (enabled) {
    soundSystem.unlock();
    soundSystem.playUiClick();
  }
  return enabled;
};
const handleToggleVfx = () => {
  const next = !gameRenderer.isHighVfx();
  gameRenderer.setHighVfx(next);
  stressControls?.setVfxEnabled(next);
  menuOverlay?.setVfxEnabled(next);
  soundSystem.playUiClick();
  return next;
};
const handleStart = (difficulty: DifficultyId, durationMinutes: number) => {
  soundSystem.unlock();
  soundSystem.playUiClick();
  startRun(state, difficulty, durationMinutes);
  stressControls?.setActiveCount(state.targetEnemyCount);
};
const handleRestart = () => {
  soundSystem.unlock();
  soundSystem.playUiClick();
  resetPrototypeRun(state);
  stressControls?.setActiveCount(state.targetEnemyCount);
};
const handleTogglePause = () => {
  soundSystem.playUiClick();
  togglePauseRun(state);
};
const handleReturnToMenu = () => {
  soundSystem.playUiClick();
  resetPrototypeRun(state);
  setGamePhase(state, 'menu');
  stressControls?.setActiveCount(state.targetEnemyCount);
};

const driveHud = new DriveHud(container, handleTogglePause);
menuOverlay = new MenuOverlay(
  container,
  {
    onStart: handleStart,
    onResume: () => {
      if (state.phase === 'paused') {
        soundSystem.playUiClick();
        setGamePhase(state, 'playing');
      }
    },
    onRestart: handleRestart,
    onReturnToMenu: handleReturnToMenu,
    onToggleVfx: handleToggleVfx,
    onToggleAudio: handleToggleAudio,
    onUiClick: () => soundSystem.playUiClick(),
  },
  gameRenderer.isHighVfx(),
  !soundSystem.isMuted(),
);
menuOverlay.update(state);
new GpuWarning(container, rendererInfo);

let autoToggle: AutoToggle | null = null;
const inputManager = new InputManager(
  state.vehicles.map((vehicle) => vehicle.id),
  container,
  (enabled) => {
    autoToggle?.setAutoMode(enabled);
  },
);
autoToggle = new AutoToggle(container, inputManager.getAutoMode(), () =>
  inputManager.toggleAutoMode(),
);
stressControls = new StressControls(
  container,
  state.targetEnemyCount,
  gameRenderer.isHighVfx(),
  !soundSystem.isMuted(),
  (count) => setTargetEnemyCount(state, count),
  () => {
    spawnMiniBossNow(state);
  },
  handleToggleVfx,
  handleToggleAudio,
  handleRestart,
);
const levelUpModal = new LevelUpModal(
  container,
  (idx) => {
    soundSystem.playUiClick();
    chooseLevelUpUpgrade(state, idx);
  },
  () => {
    soundSystem.playUiClick();
    rerollLevelUpChoices(state);
  },
);

window.addEventListener('keydown', (event) => {
  if (event.repeat) {
    return;
  }
  if (event.code === 'Escape' || event.code === 'KeyP') {
    if (state.phase === 'playing' || state.phase === 'paused') {
      event.preventDefault();
      handleTogglePause();
    }
  } else if (event.code === 'Enter') {
    if (document.activeElement instanceof HTMLButtonElement) {
      return;
    }
    if (state.phase === 'menu' && menuOverlay) {
      event.preventDefault();
      handleStart(
        menuOverlay.getSelectedDifficulty(),
        menuOverlay.getSelectedDuration(),
      );
    } else if (state.phase === 'victory' || state.phase === 'defeat') {
      event.preventDefault();
      handleRestart();
    }
  }
});

const projectAim = (clientX: number, clientY: number, out: Vec2): boolean =>
  gameRenderer.screenToAimPlane(clientX, clientY, out);

let lastTime = performance.now();
let lastPhase = state.phase;

function loop(now: number): void {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  const isSimFrozen = state.phase !== 'playing' || state.isPausedForLevelUp;
  inputManager.setPaused(isSimFrozen);

  const primary = state.vehicles[0];
  if (primary && !isSimFrozen) {
    inputManager.update(primary.position, projectAim, dt);
  }

  stepSimulation(state, inputManager.getCommands(), dt);
  soundSystem.updateFromState(state);

  if (state.phase !== lastPhase) {
    lastPhase = state.phase;
    container!.dataset.phase = state.phase;
  }

  // Keep subtle ambient animation running on the main menu (dt for fireflies/fog)
  const renderDt =
    state.phase === 'menu' ? dt * 0.65 : isSimFrozen ? 0 : dt;
  gameRenderer.render(state, renderDt, inputManager.getAimWorldPoint());
  fpsCounter.update(
    rawDt,
    gameRenderer.getDrawCalls(),
    state.activeEnemyCount,
  );
  levelUpModal.update(state);
  menuOverlay?.update(state);

  if (primary) {
    const config = VEHICLES[primary.typeId];
    const cooldownRatio =
      config.boostCooldown > 0
        ? Math.max(0, Math.min(1, primary.boostCooldown / config.boostCooldown))
        : 0;
    const ammoRatio =
      primary.maxAmmo > 0 ? primary.ammo / primary.maxAmmo : 0;

    driveHud.update(primary, state);
    inputManager.syncHudFeedback(
      primary.isBoosting,
      cooldownRatio,
      primary.reloadRemaining > 0,
      ammoRatio,
      primary.autoMode,
    );
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
