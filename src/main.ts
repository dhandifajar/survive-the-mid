import './style.css';
import { VEHICLES } from './data/vehicles';
import { InputManager } from './input/inputManager';
import { AutoToggle } from './render/autoToggle';
import { DriveHud } from './render/driveHud';
import { FpsCounter } from './render/fpsCounter';
import { GameRenderer } from './render/gameRenderer';
import { GpuWarning } from './render/gpuWarning';
import { LevelUpModal } from './render/levelUpModal';
import { StressControls } from './render/stressControls';
import type { Vec2 } from './simulation/types';
import {
  chooseLevelUpUpgrade,
  createSimulationState,
  rerollLevelUpChoices,
  resetPrototypeRun,
  setTargetEnemyCount,
  spawnMiniBossNow,
  stepSimulation,
} from './simulation/world';

const container = document.getElementById('app');
if (!container) {
  throw new Error('Elemen #app tidak ditemukan.');
}

const state = createSimulationState();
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
const handleRestart = () => {
  resetPrototypeRun(state);
};
const driveHud = new DriveHud(container, handleRestart);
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
new StressControls(
  container,
  state.targetEnemyCount,
  gameRenderer.isHighVfx(),
  (count) => setTargetEnemyCount(state, count),
  () => {
    spawnMiniBossNow(state);
  },
  () => {
    const next = !gameRenderer.isHighVfx();
    gameRenderer.setHighVfx(next);
    return next;
  },
  handleRestart,
);
const levelUpModal = new LevelUpModal(
  container,
  (idx) => {
    chooseLevelUpUpgrade(state, idx);
  },
  () => {
    rerollLevelUpChoices(state);
  },
);

window.addEventListener('keydown', (event) => {
  if (
    event.code === 'Enter' &&
    !event.repeat &&
    state.vehicles[0]?.destroyed &&
    !state.isPausedForLevelUp
  ) {
    handleRestart();
  }
});

const projectAim = (clientX: number, clientY: number, out: Vec2): boolean =>
  gameRenderer.screenToAimPlane(clientX, clientY, out);

let lastTime = performance.now();

function loop(now: number): void {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  inputManager.setPaused(state.isPausedForLevelUp);

  const primary = state.vehicles[0];
  if (primary && !state.isPausedForLevelUp) {
    inputManager.update(primary.position, projectAim);
  }

  stepSimulation(state, inputManager.getCommands(), dt);
  gameRenderer.render(
    state,
    state.isPausedForLevelUp ? 0 : dt,
    inputManager.getAimWorldPoint(),
  );
  fpsCounter.update(
    rawDt,
    gameRenderer.getDrawCalls(),
    state.activeEnemyCount,
  );
  levelUpModal.update(state);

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
