import { Client, type Room } from '@colyseus/sdk';
import { COOP_CONFIG, type DifficultyId } from '../data/gameConfig';
import { ELITE_CONFIG, MONSTERS } from '../data/monsters';
import { AUTO_WEAPON_ORDER } from '../data/upgrades';
import type { VehicleTypeId } from '../data/vehicles';
import type { PrimaryWeaponId } from '../data/weapons';
import { syncActiveChunks } from '../simulation/chunkMap';
import type { SimulationState, VehicleCommand } from '../simulation/types';
import { createVehicle } from '../simulation/world';
import {
  CONVOY_BULLET_VISUALS,
  CONVOY_DEFAULT_PORT,
  CONVOY_ELITE_TRAITS,
  CONVOY_HAZARD_KINDS,
  CONVOY_MONSTER_TYPES,
  CONVOY_ROOM_NAME,
  CONVOY_SHOCKWAVE_KINDS,
  CONVOY_VFX_KINDS,
  normalizeRoomCode,
  type ConvoyVfxTuple,
  type ConvoyWorldSnapshot,
  type LobbyMatchStartedPayload,
  type LobbyStateSnapshot,
  type LobbyUpdatePlayerPayload,
  type LobbyUpdateSettingsPayload,
  type RoomLookupResponse,
} from './convoyProtocol';
import type { SpikeInputPayload } from './spikeProtocol';

const INPUT_SEND_INTERVAL_SEC = 0.05;
const CONNECT_TIMEOUT_MS = 6000;
const VEHICLE_SNAP_DISTANCE = 8.0;
const ENEMY_SNAP_DISTANCE = 6.0;
const MAX_VFX_QUEUE = 128;
const RECONNECT_STORAGE_KEY = 'survive_the_mid_convoy_reconnect_v1';

export interface SavedReconnectSession {
  token: string;
  roomCode: string;
  savedAt: number;
}

function saveReconnectSession(token: string, roomCode: string): void {
  if (typeof window === 'undefined' || !token) return;
  try {
    const payload: SavedReconnectSession = {
      token,
      roomCode,
      savedAt: Date.now(),
    };
    window.sessionStorage.setItem(RECONNECT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function clearReconnectSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(RECONNECT_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadReconnectSession(): SavedReconnectSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(RECONNECT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedReconnectSession>;
    if (
      typeof parsed.token !== 'string' ||
      parsed.token.length === 0 ||
      typeof parsed.savedAt !== 'number'
    ) {
      clearReconnectSession();
      return null;
    }
    if (Date.now() - parsed.savedAt > COOP_CONFIG.reconnectGraceSec * 1000) {
      clearReconnectSession();
      return null;
    }
    return {
      token: parsed.token,
      roomCode: typeof parsed.roomCode === 'string' ? parsed.roomCode : '',
      savedAt: parsed.savedAt,
    };
  } catch {
    clearReconnectSession();
    return null;
  }
}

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
  onDrop?: () => void;
  onReconnect?: () => void;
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
  private latestWorld: ConvoyWorldSnapshot | null = null;
  private snapAgeSec = 0;
  private sendAccum = 0;
  private lastFiring = false;
  private lastBoost = false;
  private lastReload = false;
  private lastAutoMode = false;
  private leavingIntentionally = false;

  private readonly enemySlotByUid = new Map<number, number>();
  private readonly presentUids = new Set<number>();
  private readonly presentVehicleIds = new Set<string>();
  private readonly pendingVfxQueue: ConvoyVfxTuple[] = [];
  private pendingDestroyedPropIds: number[] | null = null;
  private pendingClaimedPoiIds: number[] | null = null;
  private pendingCollectedPickupIds: number[] | null = null;
  private lastSeenWorldSeq = 0;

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

  public async reconnect(
    token: string,
    callbacks: ConvoyClientCallbacks,
  ): Promise<string> {
    if (this.room) {
      const stale = this.room;
      this.room = null;
      this.leavingIntentionally = true;
      await stale.leave(true).catch(() => {});
    }
    this.leavingIntentionally = false;

    const { wsUrl } = resolveConvoyServerUrls();
    const client = new Client(wsUrl);
    let timeoutId: number | undefined;
    try {
      const reconPromise = client.reconnect(token);
      const timeoutPromise = new Promise<never>((_, reject) => {
        timeoutId = window.setTimeout(() => {
          reject(new Error('timeout'));
        }, CONNECT_TIMEOUT_MS);
      });
      const room = await Promise.race([reconPromise, timeoutPromise]);
      this.attachRoom(room, callbacks);
      if (room.reconnectionToken) {
        saveReconnectSession(room.reconnectionToken, this.lobbyState?.roomCode ?? '');
      }
      return room.sessionId;
    } catch {
      this.room = null;
      clearReconnectSession();
      throw new Error('Sesi reconnect sudah berakhir.');
    } finally {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }
    }
  }

  private resetMirrorTracking(): void {
    this.latestWorld = null;
    this.snapAgeSec = 0;
    this.sendAccum = 0;
    this.lastSeenWorldSeq = 0;
    this.enemySlotByUid.clear();
    this.presentUids.clear();
    this.presentVehicleIds.clear();
    this.pendingVfxQueue.length = 0;
    this.pendingDestroyedPropIds = null;
    this.pendingClaimedPoiIds = null;
    this.pendingCollectedPickupIds = null;
  }

  private attachRoom(room: Room, callbacks: ConvoyClientCallbacks): void {
    this.room = room;
    this.lobbyState = null;
    this.resetMirrorTracking();

    // Configure SDK automatic reconnection for brief network drops
    room.reconnection.maxRetries = 12;
    room.reconnection.minDelay = 1000;
    room.reconnection.maxDelay = 4000;
    room.reconnection.minUptime = 0;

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
      this.resetMirrorTracking();
      if (room.reconnectionToken) {
        saveReconnectSession(room.reconnectionToken, payload.roomCode);
      }
      callbacks.onMatchStarted?.(payload);
    });

    room.onMessage('convoy_state', (snapshot: ConvoyWorldSnapshot) => {
      if (!snapshot || !Array.isArray(snapshot.vehicles)) {
        return;
      }
      if (snapshot.seq <= this.lastSeenWorldSeq) {
        return;
      }
      this.lastSeenWorldSeq = snapshot.seq;
      this.latestWorld = snapshot;
      this.snapAgeSec = 0;
      if (snapshot.phase === 'victory' || snapshot.phase === 'defeat') {
        clearReconnectSession();
      }

      if (snapshot.vfx && snapshot.vfx.length > 0) {
        for (let i = 0; i < snapshot.vfx.length; i += 1) {
          if (this.pendingVfxQueue.length >= MAX_VFX_QUEUE) {
            this.pendingVfxQueue.shift();
          }
          this.pendingVfxQueue.push(snapshot.vfx[i]);
        }
      }
      if (snapshot.destroyedPropIds) {
        this.pendingDestroyedPropIds = snapshot.destroyedPropIds;
      }
      if (snapshot.claimedPoiIds) {
        this.pendingClaimedPoiIds = snapshot.claimedPoiIds;
      }
      if (snapshot.collectedPickupIds) {
        this.pendingCollectedPickupIds = snapshot.collectedPickupIds;
      }
    });

    room.onDrop(() => {
      if (!this.leavingIntentionally) {
        callbacks.onDrop?.();
      }
    });

    room.onReconnect(() => {
      if (this.lobbyState?.phase === 'playing' && room.reconnectionToken) {
        saveReconnectSession(room.reconnectionToken, this.lobbyState.roomCode);
      }
      callbacks.onReconnect?.();
    });

    room.onLeave((code: number) => {
      this.room = null;
      clearReconnectSession();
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

  public chooseUpgrade(index: number): void {
    this.room?.send('choose_upgrade', { index });
  }

  public rerollUpgrade(): void {
    this.room?.send('reroll_upgrade', {});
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
      this.latestWorld?.vehicles.length ??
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
    const snap = this.latestWorld;
    if (!snap) {
      return;
    }

    this.snapAgeSec = Math.min(0.12, this.snapAgeSec + Math.max(0, dt));
    const extrap =
      snap.phase === 'playing' && !snap.isPausedForLevelUp
        ? Math.min(0.06, this.snapAgeSec)
        : 0;

    // 1. Authoritative world metadata
    state.phase = snap.phase;
    state.difficulty = snap.difficulty;
    state.isEndless = snap.isEndless;
    state.endlessWave = snap.endlessWave;
    state.targetDurationSec = snap.targetDurationSec;
    state.elapsedTime = snap.elapsedTime + extrap;
    state.killCount = snap.killCount;
    state.level = snap.level;
    state.xp = snap.xp;
    state.xpToNext = snap.xpToNext;
    state.pendingLevelUps = snap.pendingLevelUps;
    state.isPausedForLevelUp = snap.isPausedForLevelUp;
    state.levelUpTimer = Math.max(
      0,
      snap.levelUpTimer -
        (snap.isPausedForLevelUp ? Math.min(0.2, this.snapAgeSec) : 0),
    );
    state.playerLevelUps =
      snap.isPausedForLevelUp && snap.playerLevelUps ? snap.playerLevelUps : {};
    const localId = this.room?.sessionId ?? '';
    const localPlu = localId ? state.playerLevelUps[localId] : undefined;
    if (localPlu) {
      state.rerollsRemaining = localPlu.rerollsRemaining;
      state.levelUpChoices = localPlu.choices;
    } else {
      state.rerollsRemaining = snap.rerollsRemaining;
      if (snap.isPausedForLevelUp && snap.levelUpChoices) {
        state.levelUpChoices = snap.levelUpChoices;
      } else if (!snap.isPausedForLevelUp && state.levelUpChoices.length > 0) {
        state.levelUpChoices = [];
      }
    }
    state.screenShake = snap.screenShake;
    state.poiBannerText = snap.poiBannerText;
    state.poiBannerTimer = Math.max(0, snap.poiBannerTimer - extrap);
    state.poiBannerKind = snap.poiBannerKind;
    state.chunkMap.seed = snap.seed;

    // 2. Smooth vehicles interpolation & weapon state sync
    this.presentVehicleIds.clear();
    const blend = dt > 0 ? 1 - Math.exp(-16 * dt) : 1;

    for (let i = 0; i < snap.vehicles.length; i += 1) {
      const sv = snap.vehicles[i];
      this.presentVehicleIds.add(sv.id);

      let vehicle = state.vehicles.find((v) => v.id === sv.id);
      if (
        !vehicle ||
        vehicle.typeId !== sv.typeId ||
        vehicle.weaponId !== sv.weaponId
      ) {
        const nextVeh = createVehicle(sv.id, sv.typeId, sv.x, sv.z, sv.weaponId);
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
      if (dist > VEHICLE_SNAP_DISTANCE) {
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
      vehicle.displayName = sv.name;
      vehicle.hp = sv.hp;
      vehicle.maxHp = sv.maxHp;
      vehicle.destroyed = sv.destroyed;
      vehicle.disconnected = sv.disconnected;
      vehicle.disconnectTimer = sv.disconnectTimer;
      vehicle.reviveProgress = sv.reviveProgress;
      vehicle.beingRevived = sv.beingRevived;
      vehicle.hitFlashTimer = sv.hitFlashTimer;
      vehicle.healFlashTimer = sv.healFlashTimer;
      vehicle.invulnTimer = sv.invulnTimer;
      vehicle.shieldReady = sv.shieldReady;
      vehicle.ammo = sv.ammo;
      vehicle.maxAmmo = sv.maxAmmo;
      vehicle.reloadRemaining = sv.reloadRemaining;
      vehicle.muzzleFlashTimer = sv.muzzleFlashTimer;
      vehicle.autoMode = sv.autoMode;
      vehicle.inMud = sv.inMud;
      vehicle.inRiver = sv.inRiver;
      vehicle.weaponLevel = sv.weaponLevel;
      for (let w = 0; w < AUTO_WEAPON_ORDER.length; w += 1) {
        vehicle.autoWeaponLevels[AUTO_WEAPON_ORDER[w]] = sv.autoLevels[w] ?? 0;
      }
      vehicle.lampDronePos.x = sv.lampDroneX;
      vehicle.lampDronePos.z = sv.lampDroneZ;
      vehicle.orbitTorchAngle = sv.orbitTorchAngle;
      for (let t = 0; t < vehicle.orbitTorches.length; t += 1) {
        const pair = sv.orbitTorches[t];
        if (pair) {
          vehicle.orbitTorches[t].active = true;
          vehicle.orbitTorches[t].x = pair[0];
          vehicle.orbitTorches[t].z = pair[1];
        } else {
          vehicle.orbitTorches[t].active = false;
        }
      }
      vehicle.passiveLevels.spike_bumper = sv.spikeBumper ? 1 : 0;
      vehicle.evolutions.cincin_api = sv.cincinApi;
    }

    for (let i = state.vehicles.length - 1; i >= 0; i -= 1) {
      if (!this.presentVehicleIds.has(state.vehicles[i].id)) {
        state.vehicles.splice(i, 1);
      }
    }

    // 3. ChunkMap streaming & persistent world-state deltas
    syncActiveChunks(state.chunkMap, state.vehicles);
    let mapChanged = false;
    if (this.pendingDestroyedPropIds) {
      for (let i = 0; i < this.pendingDestroyedPropIds.length; i += 1) {
        state.chunkMap.destroyedPropIds.add(this.pendingDestroyedPropIds[i]);
      }
      this.pendingDestroyedPropIds = null;
      const props = state.chunkMap.activeProps;
      for (let i = 0; i < props.length; i += 1) {
        if (state.chunkMap.destroyedPropIds.has(props[i].id) && !props[i].destroyed) {
          props[i].destroyed = true;
          props[i].isSolid = false;
          props[i].blocksBullets = false;
          mapChanged = true;
        }
      }
    }
    if (this.pendingClaimedPoiIds) {
      for (let i = 0; i < this.pendingClaimedPoiIds.length; i += 1) {
        state.chunkMap.claimedPoiIds.add(this.pendingClaimedPoiIds[i]);
      }
      this.pendingClaimedPoiIds = null;
      const pois = state.chunkMap.activePois;
      for (let i = 0; i < pois.length; i += 1) {
        if (state.chunkMap.claimedPoiIds.has(pois[i].id) && !pois[i].claimed) {
          pois[i].claimed = true;
          mapChanged = true;
        }
      }
    }
    if (this.pendingCollectedPickupIds) {
      for (let i = 0; i < this.pendingCollectedPickupIds.length; i += 1) {
        state.chunkMap.collectedPickupIds.add(this.pendingCollectedPickupIds[i]);
      }
      this.pendingCollectedPickupIds = null;
      const pickups = state.chunkMap.activeHealthPickups;
      for (let i = 0; i < pickups.length; i += 1) {
        if (
          state.chunkMap.collectedPickupIds.has(pickups[i].id) &&
          !pickups[i].collected
        ) {
          pickups[i].collected = true;
          mapChanged = true;
        }
      }
    }
    if (mapChanged) {
      state.chunkMap.version += 1;
    }

    // 4. UID-keyed smooth enemy interpolation (no fly-across slot swaps!)
    const enemies = state.enemies;
    this.presentUids.clear();
    let freeCursor = 0;
    let activeBossIndex = -1;

    for (let i = 0; i < snap.enemies.length; i += 1) {
      const tup = snap.enemies[i];
      const uid = tup[0];
      const typeIdx = tup[1];
      const tx = tup[2];
      const tz = tup[3];
      const tHeading = tup[4];
      const hp = tup[5];
      const maxHp = tup[6];
      const flags = tup[7];
      const hop = tup[8];

      this.presentUids.add(uid);
      const typeId = CONVOY_MONSTER_TYPES[typeIdx] ?? 'tuyul';
      const traitIdx = (flags >> 3) & 7;
      const eliteTrait = CONVOY_ELITE_TRAITS[traitIdx] ?? 'none';
      const isElite = eliteTrait !== 'none';

      let slot = this.enemySlotByUid.get(uid);
      let isNew = false;
      if (slot === undefined || slot >= enemies.length) {
        while (freeCursor < enemies.length && enemies[freeCursor].active) {
          freeCursor += 1;
        }
        if (freeCursor >= enemies.length) {
          continue;
        }
        slot = freeCursor;
        freeCursor += 1;
        this.enemySlotByUid.set(uid, slot);
        isNew = true;
      }

      const e = enemies[slot];
      e.active = true;
      e.uid = uid;
      e.typeId = typeId;
      e.radius = MONSTERS[typeId].radius * (isElite ? ELITE_CONFIG.radiusMul : 1);
      e.hp = hp;
      e.maxHp = maxHp;
      e.hitFlashTimer = flags & 1 ? 0.1 : 0;
      e.enraged = Boolean(flags & 2);
      e.isShadowClone = Boolean(flags & 4);
      e.eliteTrait = eliteTrait;
      e.eliteShield = flags & 64 ? 1 : 0;
      e.chargeActiveTimer = flags & 128 ? 0.1 : 0;
      e.hopProgress = hop;

      if (isNew) {
        e.position.x = tx;
        e.position.z = tz;
        e.heading = tHeading;
        e.animPhase = (uid * 0.73) % (Math.PI * 2);
      } else {
        const dist = Math.hypot(tx - e.position.x, tz - e.position.z);
        if (dist > ENEMY_SNAP_DISTANCE) {
          e.position.x = tx;
          e.position.z = tz;
          e.heading = tHeading;
        } else {
          e.position.x += (tx - e.position.x) * blend;
          e.position.z += (tz - e.position.z) * blend;
          e.heading = lerpAngle(e.heading, tHeading, blend);
        }
        if (!snap.isPausedForLevelUp && dt > 0) {
          e.animPhase = (e.animPhase + dt * 4.5) % (Math.PI * 2);
        }
      }

      if (uid === snap.activeBossUid) {
        activeBossIndex = slot;
      }
    }

    for (const [uid, slot] of this.enemySlotByUid) {
      if (!this.presentUids.has(uid)) {
        const e = enemies[slot];
        if (e && e.uid === uid) {
          e.active = false;
        }
        this.enemySlotByUid.delete(uid);
      }
    }
    state.activeEnemyCount = this.enemySlotByUid.size;
    state.activeBossIndex = activeBossIndex;

    // 5. Bullets & enemy projectiles (short dead-reckoning between 20 Hz ticks)
    const bullets = state.bullets;
    const bCount = Math.min(snap.bullets.length, bullets.length);
    for (let i = 0; i < bCount; i += 1) {
      const sb = snap.bullets[i];
      const b = bullets[i];
      const dx = -Math.sin(sb[2]);
      const dz = -Math.cos(sb[2]);
      b.active = true;
      b.position.x = sb[0] + dx * sb[3] * extrap;
      b.position.z = sb[1] + dz * sb[3] * extrap;
      b.heading = sb[2];
      b.visualKind = CONVOY_BULLET_VISUALS[sb[4]] ?? 'bullet';
      b.colorHex = sb[5];
      b.scale = sb[6];
      b.remainingRange = 8;
    }
    for (let i = bCount; i < bullets.length; i += 1) {
      bullets[i].active = false;
    }
    state.activeBulletCount = bCount;

    const eProjs = state.enemyProjectiles;
    const epCount = Math.min(snap.enemyProjectiles.length, eProjs.length);
    for (let i = 0; i < epCount; i += 1) {
      const sp = snap.enemyProjectiles[i];
      const p = eProjs[i];
      p.active = true;
      p.position.x = sp[0] + sp[2] * extrap;
      p.position.z = sp[1] + sp[3] * extrap;
      p.velocity.x = sp[2];
      p.velocity.z = sp[3];
      p.radius = sp[4];
      p.isBossShot = sp[5] === 1;
    }
    for (let i = epCount; i < eProjs.length; i += 1) {
      eProjs[i].active = false;
    }

    // 6. XP Orbs
    const orbs = state.xpOrbs;
    const oCount = Math.min(snap.xpOrbs.length, orbs.length);
    for (let i = 0; i < oCount; i += 1) {
      const so = snap.xpOrbs[i];
      const o = orbs[i];
      o.active = true;
      o.position.x = so[0];
      o.position.z = so[1];
      o.isLarge = so[2] === 1;
    }
    for (let i = oCount; i < orbs.length; i += 1) {
      orbs[i].active = false;
    }
    state.activeXpOrbCount = oCount;

    // 7. Boss / Meteor Telegraphs
    const tels = state.telegraphs;
    const tCount = Math.min(snap.telegraphs.length, tels.length);
    for (let i = 0; i < tCount; i += 1) {
      const st = snap.telegraphs[i];
      const t = tels[i];
      t.x = st[0];
      t.z = st[1];
      t.radius = st[2];
      t.progress = st[3];
      t.burstTimer = Math.max(0, st[4] - extrap);
      t.isMeteor = st[5] === 1;
      t.active = t.burstTimer <= 0;
    }
    for (let i = tCount; i < tels.length; i += 1) {
      tels[i].active = false;
      tels[i].burstTimer = 0;
    }

    // 8. Hazard Zones, Armed Mines, Lightning Bolts & Shockwaves
    const hazards = state.hazardZones;
    const hCount = Math.min(snap.hazards.length, hazards.length);
    for (let i = 0; i < hCount; i += 1) {
      const sh = snap.hazards[i];
      const h = hazards[i];
      h.active = true;
      h.kind = CONVOY_HAZARD_KINDS[sh[0]] ?? 'fire';
      h.x = sh[1];
      h.z = sh[2];
      h.originX = sh[3];
      h.originZ = sh[4];
      h.radius = sh[5];
      h.ttl = Math.max(0, sh[6] - extrap);
      h.maxTtl = sh[7];
    }
    for (let i = hCount; i < hazards.length; i += 1) {
      hazards[i].active = false;
    }

    const mines = state.mines;
    const mCount = Math.min(snap.mines.length, mines.length);
    for (let i = 0; i < mCount; i += 1) {
      const sm = snap.mines[i];
      const m = mines[i];
      m.active = true;
      m.x = sm[0];
      m.z = sm[1];
      m.radius = sm[2];
      m.armedTimer = Math.max(0, sm[3] - extrap);
      m.vortex = sm[4] === 1;
    }
    for (let i = mCount; i < mines.length; i += 1) {
      mines[i].active = false;
    }

    const bolts = state.lightningBolts;
    const lCount = Math.min(snap.lightning.length, bolts.length);
    for (let i = 0; i < lCount; i += 1) {
      const sl = snap.lightning[i];
      const l = bolts[i];
      l.active = true;
      l.x1 = sl[0];
      l.z1 = sl[1];
      l.x2 = sl[2];
      l.z2 = sl[3];
      l.ttl = Math.max(0, sl[4] - extrap);
      l.maxTtl = sl[5];
      l.level = sl[6];
      l.hopIndex = sl[7];
    }
    for (let i = lCount; i < bolts.length; i += 1) {
      bolts[i].active = false;
    }

    const waves = state.shockwaves;
    const swCount = Math.min(snap.shockwaves.length, waves.length);
    for (let i = 0; i < swCount; i += 1) {
      const ss = snap.shockwaves[i];
      const sw = waves[i];
      sw.active = true;
      sw.kind = CONVOY_SHOCKWAVE_KINDS[ss[0]] ?? 'horn';
      sw.x = ss[1];
      sw.z = ss[2];
      sw.radius = ss[3];
      sw.age = Math.min(ss[5], ss[4] + extrap);
      sw.duration = ss[5];
      sw.colorHex = ss[6];
      sw.angle = ss[7];
    }
    for (let i = swCount; i < waves.length; i += 1) {
      waves[i].active = false;
    }

    // 9. Drain queued VFX events into local ring buffer for GameRenderer & SoundSystem
    if (this.pendingVfxQueue.length > 0) {
      const vPool = state.vfxEvents;
      const vLen = vPool.length;
      while (this.pendingVfxQueue.length > 0) {
        const sv = this.pendingVfxQueue.shift()!;
        state.vfxSeq += 1;
        const slot = vPool[(state.vfxSeq - 1) & (vLen - 1)];
        slot.seq = state.vfxSeq;
        slot.kind = CONVOY_VFX_KINDS[sv[1]] ?? 'hit';
        slot.x = sv[2];
        slot.y = sv[3];
        slot.z = sv[4];
        slot.scale = sv[5];
      }
    }
  }

  public async disconnect(): Promise<void> {
    clearReconnectSession();
    const room = this.room;
    this.room = null;
    this.lobbyState = null;
    this.resetMirrorTracking();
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
