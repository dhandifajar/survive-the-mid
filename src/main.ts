import './style.css';
import { VEHICLES } from './data/vehicles';
import { InputManager } from './input/inputManager';
import { AutoToggle } from './render/autoToggle';
import { DriveHud } from './render/driveHud';
import { FpsCounter } from './render/fpsCounter';
import { GameRenderer } from './render/gameRenderer';
import type { Vec2 } from './simulation/types';
import { createSimulationState, stepSimulation } from './simulation/world';

const container = document.getElementById('app');
if (!container) {
  throw new Error('Elemen #app tidak ditemukan.');
}

const state = createSimulationState();
const gameRenderer = new GameRenderer(container);
const fpsCounter = new FpsCounter(container);
const driveHud = new DriveHud(container);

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

const projectAim = (clientX: number, clientY: number, out: Vec2): boolean =>
  gameRenderer.screenToAimPlane(clientX, clientY, out);

let lastTime = performance.now();

function loop(now: number): void {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  const primary = state.vehicles[0];
  if (primary) {
    inputManager.update(primary.position, projectAim);
  }

  stepSimulation(state, inputManager.getCommands(), dt);
  gameRenderer.render(state, dt, inputManager.getAimWorldPoint());
  fpsCounter.update(rawDt, gameRenderer.getDrawCalls());

  if (primary) {
    const config = VEHICLES[primary.typeId];
    const cooldownRatio =
      config.boostCooldown > 0
        ? Math.max(0, Math.min(1, primary.boostCooldown / config.boostCooldown))
        : 0;
    const ammoRatio =
      primary.maxAmmo > 0 ? primary.ammo / primary.maxAmmo : 0;

    driveHud.update(primary);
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
