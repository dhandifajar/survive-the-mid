import { PASSIVE_STATS, XP_CONFIG } from '../data/upgrades';
import { VEHICLES } from '../data/vehicles';
import type { SimulationState, VehicleState, XpOrbState } from './types';

export function createXpOrbPool(capacity: number): XpOrbState[] {
  const pool: XpOrbState[] = new Array(capacity);
  for (let i = 0; i < capacity; i += 1) {
    pool[i] = {
      active: false,
      position: { x: 0, z: 0 },
      value: 0,
      isLarge: false,
      magnetizedBy: '',
    };
  }
  return pool;
}

export function clearAllXpOrbs(state: SimulationState): void {
  const orbs = state.xpOrbs;
  for (let i = 0; i < orbs.length; i += 1) {
    orbs[i].active = false;
    orbs[i].magnetizedBy = '';
  }
  state.activeXpOrbCount = 0;
}

export function spawnOrMergeXpOrb(
  state: SimulationState,
  x: number,
  z: number,
  value: number,
): void {
  if (value <= 0) {
    return;
  }

  const orbs = state.xpOrbs;
  const mergeRadiusSq = XP_CONFIG.mergeRadius * XP_CONFIG.mergeRadius;
  let freeIdx = -1;
  let nearestIdx = -1;
  let nearestDistSq = Infinity;

  for (let i = 0; i < orbs.length; i += 1) {
    const orb = orbs[i];
    if (!orb.active) {
      if (freeIdx === -1) {
        freeIdx = i;
      }
      continue;
    }

    const dx = orb.position.x - x;
    const dz = orb.position.z - z;
    const distSq = dx * dx + dz * dz;
    if (distSq < nearestDistSq) {
      nearestDistSq = distSq;
      nearestIdx = i;
    }

    if (orb.magnetizedBy === '' && distSq <= mergeRadiusSq) {
      orb.value += value;
      if (orb.value >= XP_CONFIG.largeOrbThreshold) {
        orb.isLarge = true;
      }
      return;
    }
  }

  if (freeIdx !== -1) {
    const slot = orbs[freeIdx];
    slot.active = true;
    slot.position.x = x;
    slot.position.z = z;
    slot.value = value;
    slot.isLarge = value >= XP_CONFIG.largeOrbThreshold;
    slot.magnetizedBy = '';
    state.activeXpOrbCount += 1;
    return;
  }

  // Pool saturated: merge into nearest active orb so no XP is lost
  if (nearestIdx !== -1) {
    const target = orbs[nearestIdx];
    target.value += value;
    if (target.value >= XP_CONFIG.largeOrbThreshold) {
      target.isLarge = true;
    }
  }
}

function getVehicleMagnetRadius(vehicle: VehicleState): number {
  const vCfg = VEHICLES[vehicle.typeId];
  const magnetLvl = vehicle.passiveLevels.magnet;
  const bonus =
    magnetLvl > 0 ? PASSIVE_STATS.magnet.radiusBonus[magnetLvl - 1] : 0;
  return XP_CONFIG.baseMagnetRadius * vCfg.xpMagnetMultiplier * (1 + bonus);
}

export function stepXpOrbs(
  state: SimulationState,
  dt: number,
  onCollectXp: (
    state: SimulationState,
    amount: number,
    collector: VehicleState,
  ) => void,
): void {
  const orbs = state.xpOrbs;
  const vehicles = state.vehicles;
  const pickupRadiusSq = XP_CONFIG.pickupRadius * XP_CONFIG.pickupRadius;
  let activeCount = 0;

  for (let i = 0; i < orbs.length; i += 1) {
    const orb = orbs[i];
    if (!orb.active) {
      continue;
    }

    let collector: VehicleState | null = null;
    let collectorDistSq = Infinity;

    for (let v = 0; v < vehicles.length; v += 1) {
      const vehicle = vehicles[v];
      if (vehicle.destroyed) {
        continue;
      }
      const dx = vehicle.position.x - orb.position.x;
      const dz = vehicle.position.z - orb.position.z;
      const distSq = dx * dx + dz * dz;
      const magRadius = getVehicleMagnetRadius(vehicle);
      const alreadyMagnetized = orb.magnetizedBy === vehicle.id;

      if (
        (alreadyMagnetized || distSq <= magRadius * magRadius) &&
        distSq < collectorDistSq
      ) {
        collector = vehicle;
        collectorDistSq = distSq;
      }
    }

    if (collector) {
      orb.magnetizedBy = collector.id;
      if (collectorDistSq <= pickupRadiusSq) {
        const value = orb.value;
        orb.active = false;
        orb.magnetizedBy = '';
        onCollectXp(state, value, collector);
        continue;
      }

      const dist = Math.sqrt(collectorDistSq);
      const step = Math.min(dist, XP_CONFIG.pullSpeed * dt);
      const inv = 1 / dist;
      orb.position.x += (collector.position.x - orb.position.x) * inv * step;
      orb.position.z += (collector.position.z - orb.position.z) * inv * step;
    } else {
      orb.magnetizedBy = '';
    }

    activeCount += 1;
  }

  state.activeXpOrbCount = activeCount;
}
