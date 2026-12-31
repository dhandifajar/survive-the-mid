import './style.css';
import { InputManager } from './input/inputManager';
import { FpsCounter } from './render/fpsCounter';
import { GameRenderer } from './render/gameRenderer';
import { createSimulationState, stepSimulation } from './simulation/world';

const container = document.getElementById('app');
if (!container) {
  throw new Error('Elemen #app tidak ditemukan.');
}

const state = createSimulationState();
const inputManager = new InputManager(state.vehicles.map((vehicle) => vehicle.id));
const gameRenderer = new GameRenderer(container);
const fpsCounter = new FpsCounter(container);

let lastTime = performance.now();

function loop(now: number): void {
  const rawDt = (now - lastTime) / 1000;
  lastTime = now;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);

  stepSimulation(state, inputManager.getCommands(), dt);
  gameRenderer.render(state);
  fpsCounter.update(rawDt, gameRenderer.getDrawCalls());

  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
