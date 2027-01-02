import { Room, type Client } from '@colyseus/core';
import {
  COOP_CONFIG,
  DEFAULT_DIFFICULTY,
  DEFAULT_DURATION_MINUTES,
  DIFFICULTIES,
  DURATION_OPTIONS,
  type DifficultyId,
} from '../../src/data/gameConfig';
import { AUTO_WEAPON_ORDER } from '../../src/data/upgrades';
import { DEFAULT_VEHICLE, VEHICLES, type VehicleTypeId } from '../../src/data/vehicles';
import {
  DEFAULT_PRIMARY_WEAPON,
  PRIMARY_WEAPONS,
  type PrimaryWeaponId,
} from '../../src/data/weapons';
import {
  CONVOY_BULLET_VISUALS,
  CONVOY_ELITE_TRAITS,
  CONVOY_HAZARD_KINDS,
  CONVOY_MAX_ENEMIES,
  CONVOY_MAX_PLAYERS,
  CONVOY_MONSTER_TYPES,
  CONVOY_SHOCKWAVE_KINDS,
  CONVOY_VFX_KINDS,
  q2,
  sanitizePlayerName,
  type ConvoyBulletTuple,
  type ConvoyEnemyProjTuple,
  type ConvoyEnemyTuple,
  type ConvoyHazardTuple,
  type ConvoyLightningTuple,
  type ConvoyMineTuple,
  type ConvoyShockwaveTuple,
  type ConvoyTelegraphTuple,
  type ConvoyVehicleSnapshot,
  type ConvoyVfxTuple,
  type ConvoyWorldSnapshot,
  type ConvoyXpOrbTuple,
  type LobbyMatchStartedPayload,
  type LobbyPhase,
  type LobbyPlayerInfo,
  type LobbySettings,
  type LobbyStateSnapshot,
  type LobbyUpdatePlayerPayload,
  type LobbyUpdateSettingsPayload,
} from '../../src/net/convoyProtocol';
import type { SpikeInputPayload } from '../../src/net/spikeProtocol';
import { syncActiveChunks } from '../../src/simulation/chunkMap';
import type { SimulationState, VehicleCommand } from '../../src/simulation/types';
import {
  chooseLevelUpUpgradeForVehicle,
  createSimulationState,
  createVehicle,
  removeVehicleFromLevelUp,
  rerollLevelUpChoicesForVehicle,
  setGamePhase,
  setTargetEnemyCount,
  setVehicleDisconnected,
  startConvoyMatch,
  stepSimulation,
} from '../../src/simulation/world';
import {
  allocateRoomCode,
  unregisterRoomCode,
  updateRoomListing,
} from '../roomRegistry';

const SIM_TICK_RATE = 30;
const BROADCAST_INTERVAL_SEC = 0.05; // 20 Hz authoritative snapshots
const MAX_SNAPSHOT_BULLETS = 160;
const MAX_SNAPSHOT_XP_ORBS = 160;
const MAX_SNAPSHOT_ENEMY_PROJ = 48;
const MAX_SNAPSHOT_HAZARDS = 48;
const MAX_SNAPSHOT_MINES = 24;
const MAX_SNAPSHOT_LIGHTNING = 36;
const MAX_SNAPSHOT_SHOCKWAVES = 24;

const MONSTER_INDEX = new Map<string, number>(
  CONVOY_MONSTER_TYPES.map((id, i) => [id, i]),
);
const ELITE_INDEX = new Map<string, number>(
  CONVOY_ELITE_TRAITS.map((id, i) => [id, i]),
);
const BULLET_VIS_INDEX = new Map<string, number>(
  CONVOY_BULLET_VISUALS.map((id, i) => [id, i]),
);
const HAZARD_INDEX = new Map<string, number>(
  CONVOY_HAZARD_KINDS.map((id, i) => [id, i]),
);
const SHOCKWAVE_INDEX = new Map<string, number>(
  CONVOY_SHOCKWAVE_KINDS.map((id, i) => [id, i]),
);
const VFX_INDEX = new Map<string, number>(
  CONVOY_VFX_KINDS.map((id, i) => [id, i]),
);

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
  reconnectGraceSec?: unknown;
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
  private snapshotSeq = 0;
  private lastBroadcastVfxSeq = 0;
  private lastPausedForLevelUp = false;
  private lastDestroyedPropCount = 0;
  private lastClaimedPoiCount = 0;
  private lastCollectedPickupCount = 0;
  private finalPhaseBroadcasted = false;
  private reconnectGraceSec: number = COOP_CONFIG.reconnectGraceSec;

  override onCreate(options?: ConvoyCreateOptions): void {
    this.roomCode = allocateRoomCode(this.roomId);
    this.lobbyPhase = 'lobby';
    this.hostSessionId = '';
    const rawGrace = options?.reconnectGraceSec;
    this.reconnectGraceSec =
      typeof rawGrace === 'number' && Number.isFinite(rawGrace)
        ? Math.max(1, Math.min(COOP_CONFIG.reconnectGraceSec, rawGrace))
        : COOP_CONFIG.reconnectGraceSec;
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

    this.onMessage('choose_upgrade', (client: Client, payload: { index?: unknown }) => {
      if (
        this.lobbyPhase !== 'playing' ||
        !this.simState.isPausedForLevelUp ||
        typeof payload?.index !== 'number'
      ) {
        return;
      }
      if (
        chooseLevelUpUpgradeForVehicle(
          this.simState,
          client.sessionId,
          Math.floor(payload.index),
        )
      ) {
        this.lastPausedForLevelUp = this.simState.isPausedForLevelUp;
        this.broadcastAccum = 0;
        this.broadcastWorldSnapshot();
      }
    });

    this.onMessage('reroll_upgrade', (client: Client) => {
      if (this.lobbyPhase !== 'playing' || !this.simState.isPausedForLevelUp) {
        return;
      }
      if (rerollLevelUpChoicesForVehicle(this.simState, client.sessionId)) {
        this.broadcastWorldSnapshot();
      }
    });

    this.setFixedTimestep((ctx) => {
      if (this.lobbyPhase !== 'playing' || this.simState.vehicles.length === 0) {
        return;
      }

      if (this.simState.phase === 'victory' || this.simState.phase === 'defeat') {
        if (!this.finalPhaseBroadcasted) {
          this.finalPhaseBroadcasted = true;
          this.broadcastWorldSnapshot();
        }
        return;
      }

      if (this.simState.targetEnemyCount > CONVOY_MAX_ENEMIES) {
        this.simState.targetEnemyCount = CONVOY_MAX_ENEMIES;
      }

      this.commandBuffer.length = 0;
      for (const cmd of this.commandMap.values()) {
        this.commandBuffer.push(cmd);
      }

      stepSimulation(this.simState, this.commandBuffer, ctx.dt);

      for (const cmd of this.commandMap.values()) {
        cmd.reload = false;
      }

      const pauseChanged =
        this.simState.isPausedForLevelUp !== this.lastPausedForLevelUp;
      const curPhase: string = this.simState.phase;
      const finishedNow = curPhase === 'victory' || curPhase === 'defeat';

      const interval = this.simState.isPausedForLevelUp
        ? 0.2
        : BROADCAST_INTERVAL_SEC;
      this.broadcastAccum += ctx.dt;
      if (pauseChanged || finishedNow || this.broadcastAccum >= interval) {
        this.broadcastAccum = 0;
        this.lastPausedForLevelUp = this.simState.isPausedForLevelUp;
        if (finishedNow) {
          this.finalPhaseBroadcasted = true;
        }
        this.broadcastWorldSnapshot();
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

  override onDrop(client: Client): void {
    const curPhase: string = this.simState.phase;
    if (
      this.lobbyPhase !== 'playing' ||
      curPhase === 'victory' ||
      curPhase === 'defeat'
    ) {
      return;
    }
    if (!this.players.has(client.sessionId)) {
      return;
    }
    // Reserve seat for 60s; vehicle stays invulnerable on server auto-pilot
    this.allowReconnection(client, this.reconnectGraceSec);
    setVehicleDisconnected(
      this.simState,
      client.sessionId,
      true,
      this.reconnectGraceSec,
    );
    this.lastPausedForLevelUp = this.simState.isPausedForLevelUp;
    this.broadcastWorldSnapshot();
  }

  override onReconnect(client: Client): void {
    setVehicleDisconnected(this.simState, client.sessionId, false);
    const lobbySnapshot: LobbyStateSnapshot = {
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
    const startedPayload: LobbyMatchStartedPayload = {
      roomCode: this.roomCode,
      difficulty: this.lobbySettings.difficulty,
      durationMinutes: this.lobbySettings.durationMinutes,
    };
    client.send('lobby_state', lobbySnapshot);
    client.send('match_started', startedPayload);
    client.send('convoy_state', this.buildWorldSnapshot(true));
    this.broadcastWorldSnapshot();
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
      removeVehicleFromLevelUp(this.simState, client.sessionId);
      this.lastPausedForLevelUp = this.simState.isPausedForLevelUp;
      syncActiveChunks(this.simState.chunkMap, this.simState.vehicles);
      this.broadcastWorldSnapshot();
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
    this.commandMap.clear();
    this.broadcastAccum = 0;
    this.snapshotSeq = 0;
    this.lastBroadcastVfxSeq = this.simState.vfxSeq;
    this.lastPausedForLevelUp = false;
    this.lastDestroyedPropCount = 0;
    this.lastClaimedPoiCount = 0;
    this.lastCollectedPickupCount = 0;
    this.finalPhaseBroadcasted = false;

    const ordered = this.getOrderedPlayers();
    const spacing = 4.6;
    const startOffset = ((ordered.length - 1) * spacing) / 2;
    const convoyVehicles = [];
    for (let i = 0; i < ordered.length; i += 1) {
      const p = ordered[i];
      const spawnX = i * spacing - startOffset;
      const veh = createVehicle(p.sessionId, p.vehicleType, spawnX, 0, p.weaponId);
      veh.displayName = p.name;
      convoyVehicles.push(veh);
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

    startConvoyMatch(
      this.simState,
      this.lobbySettings.difficulty,
      this.lobbySettings.durationMinutes,
      convoyVehicles,
      CONVOY_MAX_ENEMIES,
    );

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
    this.broadcastWorldSnapshot();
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

  private broadcastWorldSnapshot(): void {
    this.broadcast('convoy_state', this.buildWorldSnapshot(false));
  }

  private buildWorldSnapshot(includeAllMapSets: boolean): ConvoyWorldSnapshot {
    const st = this.simState;
    this.snapshotSeq += 1;

    const vehicles: ConvoyVehicleSnapshot[] = st.vehicles.map((v) => {
      const p = this.players.get(v.id);
      const autoLevels: number[] = new Array(AUTO_WEAPON_ORDER.length);
      for (let i = 0; i < AUTO_WEAPON_ORDER.length; i += 1) {
        autoLevels[i] = v.autoWeaponLevels[AUTO_WEAPON_ORDER[i]];
      }
      const orbitTorches: Array<[number, number]> = [];
      for (let t = 0; t < v.orbitTorches.length; t += 1) {
        if (v.orbitTorches[t].active) {
          orbitTorches.push([q2(v.orbitTorches[t].x), q2(v.orbitTorches[t].z)]);
        }
      }
      return {
        id: v.id,
        name: p?.name,
        slot: p?.slot ?? 0,
        typeId: v.typeId,
        weaponId: v.weaponId,
        weaponLevel: v.weaponLevel,
        x: q2(v.position.x),
        z: q2(v.position.z),
        vx: q2(v.velocity.x),
        vz: q2(v.velocity.z),
        heading: q2(v.heading),
        speed: q2(v.speed),
        steerAngle: q2(v.steerAngle),
        aimAngle: q2(v.aimAngle),
        aimX: q2(v.aimDir.x),
        aimZ: q2(v.aimDir.z),
        auxTurretAngle: q2(v.auxTurretAngle),
        auxTurretFlashTimer: q2(v.auxTurretFlashTimer),
        isBoosting: v.isBoosting,
        boostRemaining: q2(v.boostRemaining),
        boostCooldown: q2(v.boostCooldown),
        hp: Math.ceil(v.hp),
        maxHp: Math.round(v.maxHp),
        destroyed: v.destroyed,
        disconnected: v.disconnected,
        disconnectTimer: q2(v.disconnectTimer),
        reviveProgress: q2(v.reviveProgress),
        beingRevived: v.beingRevived,
        hitFlashTimer: q2(v.hitFlashTimer),
        healFlashTimer: q2(v.healFlashTimer),
        invulnTimer: q2(v.invulnTimer),
        shieldReady: v.shieldReady,
        ammo: v.ammo,
        maxAmmo: v.maxAmmo,
        reloadRemaining: q2(v.reloadRemaining),
        muzzleFlashTimer: q2(v.muzzleFlashTimer),
        autoMode: v.autoMode,
        inMud: v.inMud,
        inRiver: v.inRiver,
        autoLevels,
        lampDroneX: q2(v.lampDronePos.x),
        lampDroneZ: q2(v.lampDronePos.z),
        orbitTorchAngle: q2(v.orbitTorchAngle),
        orbitTorches,
        spikeBumper: v.passiveLevels.spike_bumper > 0,
        cincinApi: v.evolutions.cincin_api,
      };
    });

    const enemies: ConvoyEnemyTuple[] = [];
    let activeBossUid = -1;
    const ePool = st.enemies;
    for (let i = 0; i < ePool.length && enemies.length < CONVOY_MAX_ENEMIES; i += 1) {
      const e = ePool[i];
      if (!e.active) continue;
      if (i === st.activeBossIndex) {
        activeBossUid = e.uid;
      }
      const traitIdx = ELITE_INDEX.get(e.eliteTrait) ?? 0;
      let flags = (traitIdx & 7) << 3;
      if (e.hitFlashTimer > 0) flags |= 1;
      if (e.enraged) flags |= 2;
      if (e.isShadowClone) flags |= 4;
      if (e.eliteShield > 0) flags |= 64;
      if (e.chargeActiveTimer > 0) flags |= 128;
      enemies.push([
        e.uid,
        MONSTER_INDEX.get(e.typeId) ?? 0,
        q2(e.position.x),
        q2(e.position.z),
        q2(e.heading),
        Math.ceil(e.hp),
        Math.round(e.maxHp),
        flags,
        q2(e.hopProgress),
      ]);
    }

    const bullets: ConvoyBulletTuple[] = [];
    const bPool = st.bullets;
    for (let i = 0; i < bPool.length && bullets.length < MAX_SNAPSHOT_BULLETS; i += 1) {
      const b = bPool[i];
      if (!b.active) continue;
      const spd = Math.hypot(b.velocity.x, b.velocity.z);
      bullets.push([
        q2(b.position.x),
        q2(b.position.z),
        q2(b.heading),
        q2(spd),
        BULLET_VIS_INDEX.get(b.visualKind) ?? 0,
        b.colorHex,
        q2(b.scale),
      ]);
    }

    const xpOrbs: ConvoyXpOrbTuple[] = [];
    const oPool = st.xpOrbs;
    for (let i = 0; i < oPool.length && xpOrbs.length < MAX_SNAPSHOT_XP_ORBS; i += 1) {
      const o = oPool[i];
      if (!o.active) continue;
      xpOrbs.push([q2(o.position.x), q2(o.position.z), o.isLarge ? 1 : 0]);
    }

    const enemyProjectiles: ConvoyEnemyProjTuple[] = [];
    const epPool = st.enemyProjectiles;
    for (
      let i = 0;
      i < epPool.length && enemyProjectiles.length < MAX_SNAPSHOT_ENEMY_PROJ;
      i += 1
    ) {
      const p = epPool[i];
      if (!p.active) continue;
      enemyProjectiles.push([
        q2(p.position.x),
        q2(p.position.z),
        q2(p.velocity.x),
        q2(p.velocity.z),
        q2(p.radius),
        p.isBossShot ? 1 : 0,
      ]);
    }

    const telegraphs: ConvoyTelegraphTuple[] = [];
    for (let i = 0; i < st.telegraphs.length; i += 1) {
      const t = st.telegraphs[i];
      if (!t.active && t.burstTimer <= 0) continue;
      telegraphs.push([
        q2(t.x),
        q2(t.z),
        q2(t.radius),
        q2(t.progress),
        q2(t.burstTimer),
        t.isMeteor ? 1 : 0,
      ]);
    }

    const hazards: ConvoyHazardTuple[] = [];
    const hPool = st.hazardZones;
    for (let i = 0; i < hPool.length && hazards.length < MAX_SNAPSHOT_HAZARDS; i += 1) {
      const h = hPool[i];
      if (!h.active) continue;
      hazards.push([
        HAZARD_INDEX.get(h.kind) ?? 0,
        q2(h.x),
        q2(h.z),
        q2(h.originX),
        q2(h.originZ),
        q2(h.radius),
        q2(h.ttl),
        q2(h.maxTtl),
      ]);
    }

    const mines: ConvoyMineTuple[] = [];
    const mPool = st.mines;
    for (let i = 0; i < mPool.length && mines.length < MAX_SNAPSHOT_MINES; i += 1) {
      const m = mPool[i];
      if (!m.active) continue;
      mines.push([
        q2(m.x),
        q2(m.z),
        q2(m.radius),
        q2(m.armedTimer),
        m.vortex ? 1 : 0,
      ]);
    }

    const lightning: ConvoyLightningTuple[] = [];
    const lPool = st.lightningBolts;
    for (let i = 0; i < lPool.length && lightning.length < MAX_SNAPSHOT_LIGHTNING; i += 1) {
      const l = lPool[i];
      if (!l.active) continue;
      lightning.push([
        q2(l.x1),
        q2(l.z1),
        q2(l.x2),
        q2(l.z2),
        q2(l.ttl),
        q2(l.maxTtl),
        l.level,
        l.hopIndex,
      ]);
    }

    const shockwaves: ConvoyShockwaveTuple[] = [];
    const sPool = st.shockwaves;
    for (
      let i = 0;
      i < sPool.length && shockwaves.length < MAX_SNAPSHOT_SHOCKWAVES;
      i += 1
    ) {
      const sw = sPool[i];
      if (!sw.active) continue;
      shockwaves.push([
        SHOCKWAVE_INDEX.get(sw.kind) ?? 0,
        q2(sw.x),
        q2(sw.z),
        q2(sw.radius),
        q2(sw.age),
        q2(sw.duration),
        sw.colorHex,
        q2(sw.angle),
      ]);
    }

    const vfx: ConvoyVfxTuple[] = [];
    if (st.vfxSeq > this.lastBroadcastVfxSeq) {
      const vPool = st.vfxEvents;
      const startSeq = Math.max(this.lastBroadcastVfxSeq + 1, st.vfxSeq - vPool.length + 1);
      for (let seq = startSeq; seq <= st.vfxSeq; seq += 1) {
        const ev = vPool[(seq - 1) & (vPool.length - 1)];
        if (ev.seq !== seq) continue;
        vfx.push([
          ev.seq,
          VFX_INDEX.get(ev.kind) ?? 0,
          q2(ev.x),
          q2(ev.y),
          q2(ev.z),
          q2(ev.scale),
        ]);
      }
      this.lastBroadcastVfxSeq = st.vfxSeq;
    }

    const snapshot: ConvoyWorldSnapshot = {
      seq: this.snapshotSeq,
      seed: st.chunkMap.seed,
      phase: st.phase,
      difficulty: st.difficulty,
      isEndless: st.isEndless,
      endlessWave: st.endlessWave,
      targetDurationSec: st.targetDurationSec,
      elapsedTime: q2(st.elapsedTime),
      killCount: st.killCount,
      level: st.level,
      xp: st.xp,
      xpToNext: st.xpToNext,
      pendingLevelUps: st.pendingLevelUps,
      isPausedForLevelUp: st.isPausedForLevelUp,
      levelUpTimer: q2(st.levelUpTimer),
      playerLevelUps: st.isPausedForLevelUp ? st.playerLevelUps : undefined,
      rerollsRemaining: st.rerollsRemaining,
      levelUpChoices: st.isPausedForLevelUp ? st.levelUpChoices : undefined,
      screenShake: q2(st.screenShake),
      activeBossUid,
      poiBannerText: st.poiBannerText,
      poiBannerTimer: q2(st.poiBannerTimer),
      poiBannerKind: st.poiBannerKind,
      vehicles,
      enemies,
      bullets,
      xpOrbs,
      enemyProjectiles,
      telegraphs,
      hazards,
      mines,
      lightning,
      shockwaves,
      vfx,
    };

    if (
      includeAllMapSets
        ? st.chunkMap.destroyedPropIds.size > 0
        : st.chunkMap.destroyedPropIds.size !== this.lastDestroyedPropCount
    ) {
      if (!includeAllMapSets) {
        this.lastDestroyedPropCount = st.chunkMap.destroyedPropIds.size;
      }
      snapshot.destroyedPropIds = Array.from(st.chunkMap.destroyedPropIds);
    }
    if (
      includeAllMapSets
        ? st.chunkMap.claimedPoiIds.size > 0
        : st.chunkMap.claimedPoiIds.size !== this.lastClaimedPoiCount
    ) {
      if (!includeAllMapSets) {
        this.lastClaimedPoiCount = st.chunkMap.claimedPoiIds.size;
      }
      snapshot.claimedPoiIds = Array.from(st.chunkMap.claimedPoiIds);
    }
    if (
      includeAllMapSets
        ? st.chunkMap.collectedPickupIds.size > 0
        : st.chunkMap.collectedPickupIds.size !== this.lastCollectedPickupCount
    ) {
      if (!includeAllMapSets) {
        this.lastCollectedPickupCount = st.chunkMap.collectedPickupIds.size;
      }
      snapshot.collectedPickupIds = Array.from(st.chunkMap.collectedPickupIds);
    }

    return snapshot;
  }
}
