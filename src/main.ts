import './style.css';
import { VEHICLES } from './data/vehicles';
import { InputManager } from './input/inputManager';
import { CameraToggle } from './render/cameraToggle';
import { DriveHud } from './render/driveHud';
import { FpsCounter } from './render/fpsCounter';
import { GameRenderer } from './render/gameRenderer';
import { createSimulationState, stepSimulation } from './simulation/world';

const container = document.getElementById('app');
if (!container) {
  throw new Error('Elemen #app tidak ditemukan.');
}

const state = createSimulationState();
const inputManager = new InputManager(
  state.vehicles.map((vehicle) => vehicle.id),
  container,
);
const gameRenderer = new GameRenderer(container);
const fpsCounter = new FpsCounter(container);
const driveHud = new DriveHud(container);
new CameraToggle(container, gameRenderer.getCameraMode(), () =>
  gameRenderer.toggleCameraMode(),
);

let lastTime = performance.now();

function loop(now: number): void {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  inputManager.update(gameRenderer.getCameraYaw());
  stepSimulation(state, inputManager.getCommands(), dt);
  gameRenderer.render(state, dt);
  fpsCounter.update(rawDt, gameRenderer.getDrawCalls());

  const primary = state.vehicles[0];
  if (primary) {
    const config = VEHICLES[primary.typeId];
    const cooldownRatio =
      config.boostCooldown > 0
        ? Math.max(0, Math.min(1, primary.boostCooldown / config.boostCooldown))
        : 0;
    driveHud.update(primary);
    inputManager.syncBoostFeedback(primary.isBoosting, cooldownRatio);
  }

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
