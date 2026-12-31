import { VEHICLES, type VehicleTypeId } from '../data/vehicles';
import type { SimulationState, VehicleCommand, VehicleState } from './types';

function normalizeAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  let wrapped = (angle + Math.PI) % twoPi;
  if (wrapped < 0) {
    wrapped += twoPi;
  }
  return wrapped - Math.PI;
}

function shortestAngleDiff(current: number, target: number): number {
  return normalizeAngle(target - current);
}

function clamp(value: number, min: number, max: number): number {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function moveTowards(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) {
    return target;
  }
  return current + Math.sign(target - current) * maxDelta;
}

function findCommand(
  commands: readonly VehicleCommand[],
  vehicleId: string,
): VehicleCommand | undefined {
  for (let i = 0; i < commands.length; i += 1) {
    if (commands[i].vehicleId === vehicleId) {
      return commands[i];
    }
  }
  return undefined;
}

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
    speed: 0,
    steerAngle: 0,
    isBoosting: false,
    boostRemaining: 0,
    boostCooldown: 0,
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
  commands: readonly VehicleCommand[],
  dt: number,
): void {
  state.elapsedTime += dt;

  for (let i = 0; i < state.vehicles.length; i += 1) {
    const vehicle = state.vehicles[i];
    const cmd = findCommand(commands, vehicle.id);
    const config = VEHICLES[vehicle.typeId];

    // Boost state machine
    if (vehicle.boostRemaining > 0) {
      vehicle.boostRemaining -= dt;
      if (vehicle.boostRemaining <= 0) {
        vehicle.boostRemaining = 0;
        vehicle.isBoosting = false;
        vehicle.boostCooldown = config.boostCooldown;
      }
    } else if (vehicle.boostCooldown > 0) {
      vehicle.boostCooldown = Math.max(0, vehicle.boostCooldown - dt);
    }

    if (cmd?.boost && !vehicle.isBoosting && vehicle.boostCooldown <= 0) {
      vehicle.isBoosting = true;
      vehicle.boostRemaining = config.boostDuration;
    }

    // Directional steering with turning radius
    // Convention: heading = 0 faces -Z (screen UP); forward = (-sin(h), -cos(h))
    const moveX = cmd?.moveX ?? 0;
    const moveZ = cmd?.moveZ ?? 0;
    const inputLen = Math.hypot(moveX, moveZ);
    const throttle = inputLen > 0.05 ? Math.min(inputLen, 1) : 0;

    const currentFwdX = -Math.sin(vehicle.heading);
    const currentFwdZ = -Math.cos(vehicle.heading);
    const currentFwdSpeed =
      vehicle.velocity.x * currentFwdX + vehicle.velocity.z * currentFwdZ;

    let angleDiff = 0;
    if (throttle > 0) {
      const dx = moveX / inputLen;
      const dz = moveZ / inputLen;
      const targetHeading = Math.atan2(-dx, -dz);
      angleDiff = shortestAngleDiff(vehicle.heading, targetHeading);

      const baseTurnRate = clamp(
        Math.abs(currentFwdSpeed) / config.turnRadius,
        config.minTurnRate,
        config.maxTurnRate,
      );
      const turnRate = vehicle.isBoosting
        ? baseTurnRate * config.boostTurnMultiplier
        : baseTurnRate;
      const maxTurnStep = turnRate * dt;
      vehicle.heading = normalizeAngle(
        vehicle.heading + clamp(angleDiff, -maxTurnStep, maxTurnStep),
      );

      const targetSteer = clamp(angleDiff / (Math.PI * 0.45), -1, 1);
      vehicle.steerAngle +=
        (targetSteer - vehicle.steerAngle) * Math.min(1, 12 * dt);
    } else {
      vehicle.steerAngle *= Math.exp(-10 * dt);
    }

    // Forward acceleration + lateral grip
    const fwdX = -Math.sin(vehicle.heading);
    const fwdZ = -Math.cos(vehicle.heading);
    const rightX = Math.cos(vehicle.heading);
    const rightZ = -Math.sin(vehicle.heading);

    let forwardSpeed = vehicle.velocity.x * fwdX + vehicle.velocity.z * fwdZ;
    let lateralSpeed = vehicle.velocity.x * rightX + vehicle.velocity.z * rightZ;

    if (vehicle.isBoosting) {
      const boostTarget = config.maxSpeed * config.boostSpeedMultiplier;
      forwardSpeed = moveTowards(
        forwardSpeed,
        boostTarget,
        config.boostAcceleration * dt,
      );
    } else if (throttle > 0) {
      const turnSpeedFactor = Math.abs(angleDiff) > Math.PI * 0.55 ? 0.65 : 1;
      const targetSpeed = config.maxSpeed * throttle * turnSpeedFactor;
      const rate =
        targetSpeed >= forwardSpeed ? config.acceleration : config.deceleration;
      forwardSpeed = moveTowards(forwardSpeed, targetSpeed, rate * dt);
    } else {
      forwardSpeed = moveTowards(forwardSpeed, 0, config.deceleration * dt);
    }

    lateralSpeed *= Math.exp(-config.lateralGrip * dt);
    if (Math.abs(lateralSpeed) < 0.01) {
      lateralSpeed = 0;
    }

    vehicle.velocity.x = fwdX * forwardSpeed + rightX * lateralSpeed;
    vehicle.velocity.z = fwdZ * forwardSpeed + rightZ * lateralSpeed;
    vehicle.speed = Math.hypot(vehicle.velocity.x, vehicle.velocity.z);
    vehicle.position.x += vehicle.velocity.x * dt;
    vehicle.position.z += vehicle.velocity.z * dt;
  }
}
