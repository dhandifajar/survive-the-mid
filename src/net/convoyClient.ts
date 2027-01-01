import { Client, type Room } from '@colyseus/sdk';
import type { DifficultyId } from '../data/gameConfig';
import type { VehicleTypeId } from '../data/vehicles';
import type { PrimaryWeaponId } from '../data/weapons';
import { syncActiveChunks } from '../simulation/chunkMap';
import type { SimulationState, VehicleCommand } from '../simulation/types';
import { createVehicle } from '../simulation/world';
import {
  CONVOY_DEFAULT_PORT,
  CONVOY_ROOM_NAME,
  normalizeRoomCode,
  type LobbyMatchStartedPayload,
  type LobbyStateSnapshot,
  type LobbyUpdatePlayerPayload,
  type LobbyUpdateSettingsPayload,
  type RoomLookupResponse,
} from './convoyProtocol';
import type { SpikeInputPayload, SpikeSnapshot } from './spikeProtocol';

const INPUT_SEND_INTERVAL_SEC = 0.05;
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

export function resolveConvoyServerUrls(): { wsUrl: string; httpUrl: string } {
  if (typeof window === 'undefined') {
    return {
      wsUrl: `ws://127.0.0.1:${CONVOY_DEFAULT_PORT}`,
      httpUrl: `http://127.0.0.1:${CONVOY_DEFAULT_PORT}`,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const override = params.get('server');
  if (override && override.trim().length > 0) {
    const wsUrl = override.trim().replace(/\/+$/, '');
    const httpUrl = wsUrl.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
    return { wsUrl, httpUrl };
  }
  const isHttps = window.location.protocol === 'https:';
  const host = window.location.hostname || 'localhost';
  return {
    wsUrl: `${isHttps ? 'wss' : 'ws'}://${host}:${CONVOY_DEFAULT_PORT}`,
    httpUrl: `${isHttps ? 'https' : 'http'}://${host}:${CONVOY_DEFAULT_PORT}`,
  };
}

export interface ConvoyClientCallbacks {
  onLobbyState?: (state: LobbyStateSnapshot) => void;
  onLobbyError?: (message: string) => void;
  onMatchStarted?: (payload: LobbyMatchStartedPayload) => void;
  onDisconnect?: (reason: string) => void;
}

export interface CreateConvoyRoomOptions {
  name: string;
  vehicleType: VehicleTypeId;
  weaponId: PrimaryWeaponId;
  difficulty: DifficultyId;
  durationMinutes: number;
}

export interface JoinConvoyRoomOptions {
  name: string;
  vehicleType: VehicleTypeId;
  weaponId: PrimaryWeaponId;
}

export class ConvoyClient {
  private room: Room | null = null;
  private lobbyState: LobbyStateSnapshot | null = null;
  private latestSnapshot: SpikeSnapshot | null = null;
  private sendAccum = 0;
  private lastFiring = false;
  private lastBoost = false;
  private lastReload = false;
  private lastAutoMode = false;
  private leavingIntentionally = false;

  public async createRoom(
    opts: CreateConvoyRoomOptions,
    callbacks: ConvoyClientCallbacks,
  ): Promise<string> {
    await this.disconnect();
    this.leavingIntentionally = false;

    const { wsUrl } = resolveConvoyServerUrls();
    const client = new Client(wsUrl);

    let timeoutId: number | undefined;
    try {
      const joinPromise = client.create(CONVOY_ROOM_NAME, {
        name: opts.name,
        vehicleType: opts.vehicleType,
        weaponId: opts.weaponId,
        difficulty: opts.difficulty,
        durationMinutes: opts.durationMinutes,
      });
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(() => {
          reject(new Error('timeout'));
        }, CONNECT_TIMEOUT_MS);
      });
      const room = await Promise.race([joinPromise, timeoutPromise]);
      this.attachRoom(room, callbacks);
      return room.sessionId;
    } catch {
      this.room = null;
      throw new Error(
        `Server tidak terjangkau (${wsUrl}). Jalankan "npm run server".`,
      );
    } finally {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    }
  }

  public async joinByCode(
    rawCode: string,
    opts: JoinConvoyRoomOptions,
    callbacks: ConvoyClientCallbacks,
  ): Promise<string> {
    const code = normalizeRoomCode(rawCode);
    if (code.length < 4) {
      throw new Error('Kode room minimal 4 karakter.');
    }

    await this.disconnect();
    this.leavingIntentionally = false;

    const { wsUrl, httpUrl } = resolveConvoyServerUrls();
    let lookup: RoomLookupResponse;
    try {
      const resp = await fetch(`${httpUrl}/api/rooms/${encodeURIComponent(code)}`);
      lookup = (await resp.json()) as RoomLookupResponse;
    } catch {
      throw new Error(
        `Server tidak terjangkau (${httpUrl}). Jalankan "npm run server".`,
      );
    }

    if (!lookup.found || !lookup.roomId) {
      throw new Error(lookup.error ?? 'Kode room tidak ditemukan.');
    }
    if (lookup.phase === 'playing') {
      throw new Error('Permainan di room ini sudah dimulai.');
    }
    if (
      typeof lookup.players === 'number' &&
      typeof lookup.maxPlayers === 'number' &&
      lookup.players >= lookup.maxPlayers
    ) {
      throw new Error('Room sudah penuh.');
    }

    const client = new Client(wsUrl);
    let timeoutId: number | undefined;
    try {
      const joinPromise = client.joinById(lookup.roomId, {
        name: opts.name,
        vehicleType: opts.vehicleType,
        weaponId: opts.weaponId,
      });
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(() => {
          reject(new Error('timeout'));
        }, CONNECT_TIMEOUT_MS);
      });
      const room = await Promise.race([joinPromise, timeoutPromise]);
      this.attachRoom(room, callbacks);
      return room.sessionId;
    } catch (err) {
      this.room = null;
      const msg =
        err instanceof Error && err.message && err.message !== 'timeout'
          ? err.message
          : 'Gagal bergabung ke room.';
      throw new Error(msg);
    } finally {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    }
  }

  private attachRoom(room: Room, callbacks: ConvoyClientCallbacks): void {
    this.room = room;
    this.lobbyState = null;
    this.latestSnapshot = null;
    this.sendAccum = 0;

    room.onMessage('lobby_state', (state: LobbyStateSnapshot) => {
      this.lobbyState = state;
      callbacks.onLobbyState?.(state);
    });

    room.onMessage('lobby_error', (payload: { message?: string }) => {
      if (payload?.message) {
        callbacks.onLobbyError?.(payload.message);
      }
    });

    room.onMessage('match_started', (payload: LobbyMatchStartedPayload) => {
      callbacks.onMatchStarted?.(payload);
    });

    room.onMessage('spike_state', (snapshot: SpikeSnapshot) => {
      if (snapshot && Array.isArray(snapshot.vehicles)) {
        this.latestSnapshot = snapshot;
      }
    });

    room.onLeave((code: number) => {
      this.room = null;
      if (!this.leavingIntentionally) {
        callbacks.onDisconnect?.(`Terputus dari room (kode ${code}).`);
      }
    });
  }

  public updatePlayer(patch: LobbyUpdatePlayerPayload): void {
    this.room?.send('lobby_update_player', patch);
  }

  public updateSettings(patch: LobbyUpdateSettingsPayload): void {
    this.room?.send('lobby_update_settings', patch);
  }

  public startMatch(): void {
    this.room?.send('lobby_start', {});
  }

  public isConnected(): boolean {
    return this.room !== null;
  }

  public getSessionId(): string | null {
    return this.room?.sessionId ?? null;
  }

  public getRoomCode(): string {
    return this.lobbyState?.roomCode ?? '';
  }

  public getLobbyState(): LobbyStateSnapshot | null {
    return this.lobbyState;
  }

  public getPlayerCount(): number {
    return (
      this.latestSnapshot?.vehicles.length ??
      this.lobbyState?.players.length ??
      (this.room ? 1 : 0)
    );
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

      const weaponId = sv.weaponId ?? 'machine_gun';
      let vehicle = state.vehicles.find((v) => v.id === sv.id);
      if (
        !vehicle ||
        vehicle.typeId !== sv.typeId ||
        vehicle.weaponId !== weaponId
      ) {
        const nextVeh = createVehicle(sv.id, sv.typeId, sv.x, sv.z, weaponId);
        nextVeh.heading = sv.heading;
        nextVeh.aimAngle = sv.aimAngle;
        if (!vehicle) {
          state.vehicles.push(nextVeh);
        } else {
          state.vehicles[state.vehicles.indexOf(vehicle)] = nextVeh;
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
      vehicle.auxTurretAngle = lerpAngle(
        vehicle.auxTurretAngle,
        sv.auxTurretAngle,
        blend,
      );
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
    this.lobbyState = null;
    this.latestSnapshot = null;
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
