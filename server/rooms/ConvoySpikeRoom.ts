import { Room, type Client } from '@colyseus/core';
import { DEFAULT_VEHICLE, VEHICLES, type VehicleTypeId } from '../../src/data/vehicles';
import {
  SPIKE_MAX_CLIENTS,
  type SpikeBulletSnapshot,
  type SpikeInputPayload,
  type SpikeSnapshot,
  type SpikeVehicleSnapshot,
} from '../../src/net/spikeProtocol';
import { syncActiveChunks } from '../../src/simulation/chunkMap';
import type { SimulationState, VehicleCommand } from '../../src/simulation/types';
import {
  createSimulationState,
  createVehicle,
  setGamePhase,
  setTargetEnemyCount,
  stepSimulation,
} from '../../src/simulation/world';

const SIM_TICK_RATE = 30;
const BROADCAST_INTERVAL_SEC = 0.05; // 20 Hz state snapshots
const MAX_SNAPSHOT_BULLETS = 64;

function clampUnit(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 0;
  }
  if (value < -1) return -1;
  if (value > 1) return 1;
  return value;
}

export class ConvoySpikeRoom extends Room {
  override maxClients = SPIKE_MAX_CLIENTS;

  private simState!: SimulationState;
  private readonly commandMap = new Map<string, VehicleCommand>();
  private readonly playerSlots = new Map<string, number>();
  private readonly commandBuffer: VehicleCommand[] = [];
  private broadcastAccum = 0;

  override onCreate(): void {
    this.simState = createSimulationState();
    this.simState.vehicles.length = 0;
    setTargetEnemyCount(this.simState, 0);
    setGamePhase(this.simState, 'playing');
    this.broadcastAccum = 0;

    this.onMessage('input', (client: Client, payload: Partial<SpikeInputPayload>) => {
      const cmd = this.commandMap.get(client.sessionId);
      if (!cmd || !payload || typeof payload !== 'object') {
        return;
      }
      cmd.moveX = clampUnit(payload.moveX);
      cmd.moveZ = clampUnit(payload.moveZ);
      cmd.aimX = clampUnit(payload.aimX);
      cmd.aimZ = clampUnit(payload.aimZ);
      cmd.firing = Boolean(payload.firing);
      cmd.boost = Boolean(payload.boost);
      if (payload.reload) {
        cmd.reload = true;
      }
      cmd.autoMode = Boolean(payload.autoMode);
    });

    this.setFixedTimestep((ctx) => {
      if (this.simState.vehicles.length === 0) {
        return;
      }

      this.commandBuffer.length = 0;
      for (const cmd of this.commandMap.values()) {
        this.commandBuffer.push(cmd);
      }

      stepSimulation(this.simState, this.commandBuffer, ctx.dt);

      // Clear one-shot reload flags after simulation step consumes them
      for (const cmd of this.commandMap.values()) {
        cmd.reload = false;
      }

      this.broadcastAccum += ctx.dt;
      if (this.broadcastAccum >= BROADCAST_INTERVAL_SEC) {
        this.broadcastAccum -= BROADCAST_INTERVAL_SEC;
        this.broadcastSnapshot();
      }
    }, SIM_TICK_RATE);
  }

  override onJoin(client: Client, options?: { vehicleType?: unknown }): void {
    const slot = this.allocateSlot();
    this.playerSlots.set(client.sessionId, slot);

    const rawType = options?.vehicleType;
    const vehicleType: VehicleTypeId =
      typeof rawType === 'string' && rawType in VEHICLES
        ? (rawType as VehicleTypeId)
        : DEFAULT_VEHICLE;

    const spawnX = slot * 4.5 - 2.25;
    const vehicle = createVehicle(client.sessionId, vehicleType, spawnX, 0, 'machine_gun');
    this.simState.vehicles.push(vehicle);
    this.commandMap.set(client.sessionId, {
      vehicleId: client.sessionId,
      moveX: 0,
      moveZ: 0,
      aimX: 0,
      aimZ: -1,
      firing: false,
      boost: false,
      reload: false,
      autoMode: false,
    });

    syncActiveChunks(this.simState.chunkMap, this.simState.vehicles);
    this.broadcastSnapshot();
  }

  override onLeave(client: Client): void {
    this.commandMap.delete(client.sessionId);
    this.playerSlots.delete(client.sessionId);

    const idx = this.simState.vehicles.findIndex((v) => v.id === client.sessionId);
    if (idx !== -1) {
      this.simState.vehicles.splice(idx, 1);
    }

    syncActiveChunks(this.simState.chunkMap, this.simState.vehicles);
    this.broadcastSnapshot();
  }

  private allocateSlot(): number {
    const used = new Set(this.playerSlots.values());
    for (let i = 0; i < SPIKE_MAX_CLIENTS; i += 1) {
      if (!used.has(i)) {
        return i;
      }
    }
    return this.playerSlots.size;
  }

  private broadcastSnapshot(): void {
    const vehicles: SpikeVehicleSnapshot[] = this.simState.vehicles.map((v) => ({
      id: v.id,
      typeId: v.typeId,
      slot: this.playerSlots.get(v.id) ?? 0,
      x: v.position.x,
      z: v.position.z,
      vx: v.velocity.x,
      vz: v.velocity.z,
      heading: v.heading,
      speed: v.speed,
      steerAngle: v.steerAngle,
      aimAngle: v.aimAngle,
      aimX: v.aimDir.x,
      aimZ: v.aimDir.z,
      auxTurretAngle: v.auxTurretAngle,
      auxTurretFlashTimer: v.auxTurretFlashTimer,
      isBoosting: v.isBoosting,
      boostRemaining: v.boostRemaining,
      boostCooldown: v.boostCooldown,
      hp: v.hp,
      maxHp: v.maxHp,
      ammo: v.ammo,
      maxAmmo: v.maxAmmo,
      reloadRemaining: v.reloadRemaining,
      muzzleFlashTimer: v.muzzleFlashTimer,
      inMud: v.inMud,
      inRiver: v.inRiver,
    }));

    const bullets: SpikeBulletSnapshot[] = [];
    const pool = this.simState.bullets;
    for (let i = 0; i < pool.length && bullets.length < MAX_SNAPSHOT_BULLETS; i += 1) {
      const b = pool[i];
      if (!b.active) continue;
      bullets.push({
        x: b.position.x,
        z: b.position.z,
        h: b.heading,
      });
    }

    const snapshot: SpikeSnapshot = {
      seed: this.simState.chunkMap.seed,
      elapsedTime: this.simState.elapsedTime,
      vehicles,
      bullets,
    };

    this.broadcast('spike_state', snapshot);
  }
}
