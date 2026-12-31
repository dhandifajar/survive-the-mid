import { VEHICLES, type VehicleTypeId } from '../data/vehicles';
import type { SimulationState, VehicleCommand, VehicleState } from './types';

export function createVehicle(
  id: string,
  typeId: VehicleTypeId,
  x = 0,
  z = 0,
): VehicleState {
  const config = VEHICLES[typeId];

  return {
    id,
    typeId,
    position: { x, z },
    velocity: { x: 0, z: 0 },
    heading: 0,
    hp: config.maxHp,
    maxHp: config.maxHp,
    width: config.width,
    height: config.height,
    length: config.length,
  };
}

export function createSimulationState(): SimulationState {
  return {
    elapsedTime: 0,
    vehicles: [createVehicle('local-1', 'van', 0, 0)],
  };
}

export function stepSimulation(
  state: SimulationState,
  _commands: readonly VehicleCommand[],
  dt: number,
): void {
  state.elapsedTime += dt;
}
