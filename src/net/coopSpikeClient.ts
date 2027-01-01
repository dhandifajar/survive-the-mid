import { Client, type Room } from '@colyseus/sdk';
import { DEFAULT_VEHICLE, type VehicleTypeId } from '../data/vehicles';
import { syncActiveChunks } from '../simulation/chunkMap';
import type { SimulationState, VehicleCommand } from '../simulation/types';
import { createVehicle } from '../simulation/world';
import {
  SPIKE_DEFAULT_PORT,
  SPIKE_ROOM_NAME,
  type SpikeInputPayload,
  type SpikeSnapshot,
  type SpikeVehicleSnapshot,
} from './spikeProtocol';

const INPUT_SEND_INTERVAL_SEC = 0.05; // 20 Hz
const CONNECT_TIMEOUT_MS = 6000;
const SNAP_DISTANCE = 8.0;

function normalizeAngle(angle: number): number {
  const twoPi = Math.PI * 2;
  let wrapped = (angle + Math.PI) % twoPi;
  if (wrapped < 0) {
    wrapped += twoPi;
  }
  return wrapped - Math.PI;
}

function lerpAngle(current: number, target: number, t: number): number {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * t);
}

function resolveSpikeServerUrl(): string {
  const params = new URLSearchParams(window.location.search);
  const override = params.get('server');
  if (override && override.trim().length > 0) {
    return override.trim();
  }
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const host = window.location.hostname || 'localhost';
  return `${protocol}://${host}:${SPIKE_DEFAULT_PORT}`;
}

export class CoopSpikeClient {
  private room: Room | null = null;
  private latestSnapshot: SpikeSnapshot | null = null;
  private readonly targetByVehicleId = new Map<string, SpikeVehicleSnapshot>();
  private readonly slotByVehicleId = new Map<string, number>();

  private sendAccum = 0;
  private lastFiring = false;
  private lastBoost = false;
  private lastReload = false;
  private lastAutoMode = false;
  private leavingIntentionally = false;

  public async connect(
    onDisconnect?: (reason: string) => void,
    vehicleType: VehicleTypeId = DEFAULT_VEHICLE,
  ): Promise<string> {
    await this.disconnect();
    this.leavingIntentionally = false;

    const url = resolveSpikeServerUrl();
    const client = new Client(url);

    let timeoutId: number | undefined;
    try {
      const joinPromise = client.joinOrCreate(SPIKE_ROOM_NAME, { vehicleType });
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(() => {
          reject(new Error('timeout'));
        }, CONNECT_TIMEOUT_MS);
      });
      const room = await Promise.race([joinPromise, timeoutPromise]);
      this.room = room;
      this.latestSnapshot = null;
      this.targetByVehicleId.clear();
      this.slotByVehicleId.clear();
      this.sendAccum = 0;

      room.onMessage('spike_state', (snapshot: SpikeSnapshot) => {
        if (!snapshot || !Array.isArray(snapshot.vehicles)) {
          return;
        }
        this.latestSnapshot = snapshot;
        this.targetByVehicleId.clear();
        this.slotByVehicleId.clear();
        for (let i = 0; i < snapshot.vehicles.length; i += 1) {
          const sv = snapshot.vehicles[i];
          this.targetByVehicleId.set(sv.id, sv);
          this.slotByVehicleId.set(sv.id, sv.slot);
        }
      });

      room.onLeave((code: number) => {
        this.room = null;
        if (!this.leavingIntentionally) {
          onDisconnect?.(`Terputus dari server mabar (kode ${code}).`);
        }
      });

      return room.sessionId;
    } catch {
      this.room = null;
      throw new Error(
        `Gagal terhubung ke server mabar (${url}). Jalankan "npm run server" dulu lalu coba lagi.`,
      );
    } finally {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    }
  }

  public isConnected(): boolean {
    return this.room !== null;
  }

  public getSessionId(): string | null {
    return this.room?.sessionId ?? null;
  }

  public getRoomId(): string {
    return this.room?.roomId ?? '-';
  }

  public getPlayerCount(): number {
    return this.latestSnapshot?.vehicles.length ?? (this.room ? 1 : 0);
  }

  public getPlayerSlot(id: string): number {
    return this.slotByVehicleId.get(id) ?? 0;
  }

  public sendInput(cmd: Readonly<VehicleCommand>, dt: number): void {
    const room = this.room;
    if (!room) {
      return;
    }

    const edgeChanged =
      cmd.firing !== this.lastFiring ||
      cmd.boost !== this.lastBoost ||
      cmd.reload !== this.lastReload ||
      cmd.autoMode !== this.lastAutoMode;

    this.sendAccum += dt;
    if (!edgeChanged && this.sendAccum < INPUT_SEND_INTERVAL_SEC) {
      return;
    }
    this.sendAccum = 0;
    this.lastFiring = cmd.firing;
    this.lastBoost = cmd.boost;
    this.lastReload = cmd.reload;
    this.lastAutoMode = cmd.autoMode;

    const payload: SpikeInputPayload = {
      moveX: cmd.moveX,
      moveZ: cmd.moveZ,
      aimX: cmd.aimX,
      aimZ: cmd.aimZ,
      firing: cmd.firing,
      boost: cmd.boost,
      reload: cmd.reload,
      autoMode: cmd.autoMode,
    };
    room.send('input', payload);
  }

  public applyToSimulationState(state: SimulationState, dt: number): void {
    const snap = this.latestSnapshot;
    if (!snap) {
      return;
    }

    state.elapsedTime = snap.elapsedTime;
    state.chunkMap.seed = snap.seed;

    const presentIds = new Set<string>();
    const blend = dt > 0 ? 1 - Math.exp(-16 * dt) : 1;

    for (let i = 0; i < snap.vehicles.length; i += 1) {
      const sv = snap.vehicles[i];
      presentIds.add(sv.id);

      let vehicle = state.vehicles.find((v) => v.id === sv.id);
      if (!vehicle || vehicle.typeId !== sv.typeId) {
        const nextVeh = createVehicle(sv.id, sv.typeId, sv.x, sv.z, 'machine_gun');
        nextVeh.heading = sv.heading;
        nextVeh.aimAngle = sv.aimAngle;
        if (!vehicle) {
          state.vehicles.push(nextVeh);
        } else {
          const idx = state.vehicles.indexOf(vehicle);
          state.vehicles[idx] = nextVeh;
        }
        vehicle = nextVeh;
      }

      const dist = Math.hypot(sv.x - vehicle.position.x, sv.z - vehicle.position.z);
      if (dist > SNAP_DISTANCE) {
        vehicle.position.x = sv.x;
        vehicle.position.z = sv.z;
        vehicle.heading = sv.heading;
        vehicle.aimAngle = sv.aimAngle;
      } else {
        vehicle.position.x += (sv.x - vehicle.position.x) * blend;
        vehicle.position.z += (sv.z - vehicle.position.z) * blend;
        vehicle.heading = lerpAngle(vehicle.heading, sv.heading, blend);
        vehicle.aimAngle = lerpAngle(vehicle.aimAngle, sv.aimAngle, blend);
      }

      vehicle.velocity.x = sv.vx;
      vehicle.velocity.z = sv.vz;
      vehicle.speed += (sv.speed - vehicle.speed) * blend;
      vehicle.steerAngle += (sv.steerAngle - vehicle.steerAngle) * blend;
      vehicle.aimDir.x = sv.aimX;
      vehicle.aimDir.z = sv.aimZ;
      vehicle.auxTurretAngle = lerpAngle(vehicle.auxTurretAngle, sv.auxTurretAngle, blend);
      vehicle.auxTurretFlashTimer = sv.auxTurretFlashTimer;
      vehicle.isBoosting = sv.isBoosting;
      vehicle.boostRemaining = sv.boostRemaining;
      vehicle.boostCooldown = sv.boostCooldown;
      vehicle.hp = sv.hp;
      vehicle.maxHp = sv.maxHp;
      vehicle.ammo = sv.ammo;
      vehicle.maxAmmo = sv.maxAmmo;
      vehicle.reloadRemaining = sv.reloadRemaining;
      vehicle.muzzleFlashTimer = sv.muzzleFlashTimer;
      vehicle.inMud = sv.inMud;
      vehicle.inRiver = sv.inRiver;
      vehicle.destroyed = false;
    }

    for (let i = state.vehicles.length - 1; i >= 0; i -= 1) {
      if (!presentIds.has(state.vehicles[i].id)) {
        state.vehicles.splice(i, 1);
      }
    }

    syncActiveChunks(state.chunkMap, state.vehicles);

    // Mirror authoritative server bullets into the local instanced bullet pool
    const bullets = state.bullets;
    const snapBullets = snap.bullets;
    const activeCount = Math.min(snapBullets.length, bullets.length);
    for (let i = 0; i < activeCount; i += 1) {
      const sb = snapBullets[i];
      const b = bullets[i];
      b.active = true;
      b.position.x = sb.x;
      b.position.z = sb.z;
      b.heading = sb.h;
    }
    for (let i = activeCount; i < bullets.length; i += 1) {
      bullets[i].active = false;
    }
    state.activeBulletCount = activeCount;
  }

  public async disconnect(): Promise<void> {
    const room = this.room;
    this.room = null;
    this.latestSnapshot = null;
    this.targetByVehicleId.clear();
    this.slotByVehicleId.clear();
    this.leavingIntentionally = true;
    if (room) {
      try {
        await room.leave(true);
      } catch {
        // ignore close errors during teardown
      }
    }
  }
}
