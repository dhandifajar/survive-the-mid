import { Room, type Client } from '@colyseus/core';
import {
  DEFAULT_DIFFICULTY,
  DEFAULT_DURATION_MINUTES,
  DIFFICULTIES,
  DURATION_OPTIONS,
  type DifficultyId,
} from '../../src/data/gameConfig';
import { DEFAULT_VEHICLE, VEHICLES, type VehicleTypeId } from '../../src/data/vehicles';
import {
  DEFAULT_PRIMARY_WEAPON,
  PRIMARY_WEAPONS,
  type PrimaryWeaponId,
} from '../../src/data/weapons';
import {
  CONVOY_MAX_PLAYERS,
  sanitizePlayerName,
  type LobbyMatchStartedPayload,
  type LobbyPhase,
  type LobbyPlayerInfo,
  type LobbySettings,
  type LobbyStateSnapshot,
  type LobbyUpdatePlayerPayload,
  type LobbyUpdateSettingsPayload,
} from '../../src/net/convoyProtocol';
import type {
  SpikeBulletSnapshot,
  SpikeInputPayload,
  SpikeSnapshot,
  SpikeVehicleSnapshot,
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
import {
  allocateRoomCode,
  unregisterRoomCode,
  updateRoomListing,
} from '../roomRegistry';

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

function parseDifficulty(raw: unknown): DifficultyId {
  if (typeof raw === 'string' && raw in DIFFICULTIES) {
    return raw as DifficultyId;
  }
  return DEFAULT_DIFFICULTY;
}

function parseDurationMinutes(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    for (let i = 0; i < DURATION_OPTIONS.length; i += 1) {
      if (DURATION_OPTIONS[i].unlocked && DURATION_OPTIONS[i].minutes === raw) {
        return raw;
      }
    }
  }
  return DEFAULT_DURATION_MINUTES;
}

function parseVehicleType(raw: unknown): VehicleTypeId {
  if (typeof raw === 'string' && raw in VEHICLES) {
    return raw as VehicleTypeId;
  }
  return DEFAULT_VEHICLE;
}

function parseWeaponId(raw: unknown): PrimaryWeaponId {
  if (typeof raw === 'string' && raw in PRIMARY_WEAPONS) {
    return raw as PrimaryWeaponId;
  }
  return DEFAULT_PRIMARY_WEAPON;
}

interface ConvoyCreateOptions {
  difficulty?: unknown;
  durationMinutes?: unknown;
}

interface ConvoyJoinOptions {
  name?: unknown;
  vehicleType?: unknown;
  weaponId?: unknown;
}

export class ConvoyRoom extends Room {
  override maxClients = CONVOY_MAX_PLAYERS;

  private roomCode = '';
  private lobbyPhase: LobbyPhase = 'lobby';
  private hostSessionId = '';
  private lobbySettings: LobbySettings = {
    difficulty: DEFAULT_DIFFICULTY,
    durationMinutes: DEFAULT_DURATION_MINUTES,
  };

  private readonly players = new Map<string, LobbyPlayerInfo>();
  private simState!: SimulationState;
  private readonly commandMap = new Map<string, VehicleCommand>();
  private readonly commandBuffer: VehicleCommand[] = [];
  private broadcastAccum = 0;

  override onCreate(options?: ConvoyCreateOptions): void {
    this.roomCode = allocateRoomCode(this.roomId);
    this.lobbyPhase = 'lobby';
    this.hostSessionId = '';
    this.lobbySettings = {
      difficulty: parseDifficulty(options?.difficulty),
      durationMinutes: parseDurationMinutes(options?.durationMinutes),
    };
    this.simState = createSimulationState();
    this.simState.vehicles.length = 0;
    setTargetEnemyCount(this.simState, 0);
    setGamePhase(this.simState, 'menu');
    this.broadcastAccum = 0;

    this.onMessage(
      'lobby_update_player',
      (client: Client, payload: Partial<LobbyUpdatePlayerPayload>) => {
        if (this.lobbyPhase !== 'lobby' || !payload || typeof payload !== 'object') {
          return;
        }
        const player = this.players.get(client.sessionId);
        if (!player) {
          return;
        }
        if (payload.name !== undefined) {
          player.name = sanitizePlayerName(payload.name, player.name);
        }
        if (payload.vehicleType !== undefined) {
          player.vehicleType = parseVehicleType(payload.vehicleType);
        }
        if (payload.weaponId !== undefined) {
          player.weaponId = parseWeaponId(payload.weaponId);
        }
        if (typeof payload.ready === 'boolean') {
          player.ready = player.isHost ? true : payload.ready;
        }
        this.broadcastLobbyState();
      },
    );

    this.onMessage(
      'lobby_update_settings',
      (client: Client, payload: Partial<LobbyUpdateSettingsPayload>) => {
        if (
          this.lobbyPhase !== 'lobby' ||
          client.sessionId !== this.hostSessionId ||
          !payload ||
          typeof payload !== 'object'
        ) {
          return;
        }
        if (payload.difficulty !== undefined) {
          this.lobbySettings.difficulty = parseDifficulty(payload.difficulty);
        }
        if (payload.durationMinutes !== undefined) {
          this.lobbySettings.durationMinutes = parseDurationMinutes(
            payload.durationMinutes,
          );
        }
        this.broadcastLobbyState();
      },
    );

    this.onMessage('lobby_start', (client: Client) => {
      if (this.lobbyPhase !== 'lobby' || client.sessionId !== this.hostSessionId) {
        return;
      }
      for (const p of this.players.values()) {
        if (!p.isHost && !p.ready) {
          client.send('lobby_error', {
            message: 'Tunggu semua pemain siap.',
          });
          return;
        }
      }
      this.startMatch();
    });

    this.onMessage('input', (client: Client, payload: Partial<SpikeInputPayload>) => {
      if (this.lobbyPhase !== 'playing' || !payload || typeof payload !== 'object') {
        return;
      }
      const cmd = this.commandMap.get(client.sessionId);
      if (!cmd) {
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
      if (this.lobbyPhase !== 'playing' || this.simState.vehicles.length === 0) {
        return;
      }

      this.commandBuffer.length = 0;
      for (const cmd of this.commandMap.values()) {
        this.commandBuffer.push(cmd);
      }

      stepSimulation(this.simState, this.commandBuffer, ctx.dt);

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

  override onAuth(): boolean {
    if (this.lobbyPhase !== 'lobby') {
      throw new Error('Permainan sudah dimulai.');
    }
    if (this.players.size >= CONVOY_MAX_PLAYERS) {
      throw new Error('Room sudah penuh.');
    }
    return true;
  }

  override onJoin(client: Client, options?: ConvoyJoinOptions): void {
    const slot = this.allocateSlot();
    const isHost = this.hostSessionId.length === 0;
    if (isHost) {
      this.hostSessionId = client.sessionId;
    }
    const info: LobbyPlayerInfo = {
      sessionId: client.sessionId,
      name: sanitizePlayerName(options?.name, `Pemain ${slot + 1}`),
      slot,
      vehicleType: parseVehicleType(options?.vehicleType),
      weaponId: parseWeaponId(options?.weaponId),
      ready: isHost,
      isHost,
    };
    this.players.set(client.sessionId, info);
    updateRoomListing(this.roomCode, {
      players: this.players.size,
      phase: this.lobbyPhase,
    });
    this.broadcastLobbyState();
  }

  override onLeave(client: Client): void {
    this.players.delete(client.sessionId);
    this.commandMap.delete(client.sessionId);

    if (client.sessionId === this.hostSessionId) {
      const nextHost = this.findLowestSlotPlayer();
      this.hostSessionId = nextHost?.sessionId ?? '';
      if (nextHost) {
        nextHost.isHost = true;
        nextHost.ready = true;
      }
    }

    if (this.lobbyPhase === 'playing') {
      const idx = this.simState.vehicles.findIndex((v) => v.id === client.sessionId);
      if (idx !== -1) {
        this.simState.vehicles.splice(idx, 1);
      }
      syncActiveChunks(this.simState.chunkMap, this.simState.vehicles);
      this.broadcastSnapshot();
    }

    updateRoomListing(this.roomCode, {
      players: this.players.size,
      phase: this.lobbyPhase,
    });
    this.broadcastLobbyState();
  }

  override onDispose(): void {
    if (this.roomCode) {
      unregisterRoomCode(this.roomCode);
    }
  }

  private startMatch(): void {
    this.lobbyPhase = 'playing';
    this.simState = createSimulationState();
    this.simState.vehicles.length = 0;
    this.simState.difficulty = this.lobbySettings.difficulty;
    this.simState.isEndless = this.lobbySettings.durationMinutes <= 0;
    this.simState.targetDurationSec = this.simState.isEndless
      ? 0
      : this.lobbySettings.durationMinutes * 60;
    // Task 3.1 focuses on room & lobby + synced convoy spawn;
    // authoritative shared enemies/XP/revive come in Tasks 3.2 & 3.3.
    setTargetEnemyCount(this.simState, 0);
    setGamePhase(this.simState, 'playing');
    this.commandMap.clear();
    this.broadcastAccum = 0;

    const ordered = this.getOrderedPlayers();
    const spacing = 4.6;
    const startOffset = ((ordered.length - 1) * spacing) / 2;
    for (let i = 0; i < ordered.length; i += 1) {
      const p = ordered[i];
      const spawnX = i * spacing - startOffset;
      const veh = createVehicle(p.sessionId, p.vehicleType, spawnX, 0, p.weaponId);
      this.simState.vehicles.push(veh);
      this.commandMap.set(p.sessionId, {
        vehicleId: p.sessionId,
        moveX: 0,
        moveZ: 0,
        aimX: 0,
        aimZ: -1,
        firing: false,
        boost: false,
        reload: false,
        autoMode: false,
      });
    }

    syncActiveChunks(this.simState.chunkMap, this.simState.vehicles);
    updateRoomListing(this.roomCode, {
      players: this.players.size,
      phase: 'playing',
    });
    void this.lock();

    const startedPayload: LobbyMatchStartedPayload = {
      roomCode: this.roomCode,
      difficulty: this.lobbySettings.difficulty,
      durationMinutes: this.lobbySettings.durationMinutes,
    };
    this.broadcastLobbyState();
    this.broadcast('match_started', startedPayload);
    this.broadcastSnapshot();
  }

  private allocateSlot(): number {
    const used = new Set<number>();
    for (const p of this.players.values()) {
      used.add(p.slot);
    }
    for (let i = 0; i < CONVOY_MAX_PLAYERS; i += 1) {
      if (!used.has(i)) {
        return i;
      }
    }
    return this.players.size;
  }

  private getOrderedPlayers(): LobbyPlayerInfo[] {
    return Array.from(this.players.values()).sort((a, b) => a.slot - b.slot);
  }

  private findLowestSlotPlayer(): LobbyPlayerInfo | null {
    const ordered = this.getOrderedPlayers();
    return ordered[0] ?? null;
  }

  private broadcastLobbyState(): void {
    const snapshot: LobbyStateSnapshot = {
      roomCode: this.roomCode,
      roomId: this.roomId,
      phase: this.lobbyPhase,
      hostSessionId: this.hostSessionId,
      settings: {
        difficulty: this.lobbySettings.difficulty,
        durationMinutes: this.lobbySettings.durationMinutes,
      },
      players: this.getOrderedPlayers(),
    };
    this.broadcast('lobby_state', snapshot);
  }

  private broadcastSnapshot(): void {
    const vehicles: SpikeVehicleSnapshot[] = this.simState.vehicles.map((v) => {
      const p = this.players.get(v.id);
      return {
        id: v.id,
        name: p?.name,
        typeId: v.typeId,
        weaponId: v.weaponId,
        slot: p?.slot ?? 0,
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
      };
    });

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
