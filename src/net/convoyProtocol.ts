import type { DifficultyId } from '../data/gameConfig';
import type { VehicleTypeId } from '../data/vehicles';
import type { PrimaryWeaponId } from '../data/weapons';

export const CONVOY_ROOM_NAME = 'convoy';
export const CONVOY_DEFAULT_PORT = 2567;
export const CONVOY_MAX_PLAYERS = 4;
export const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;

export type LobbyPhase = 'lobby' | 'playing';

export interface LobbyPlayerInfo {
  sessionId: string;
  name: string;
  slot: number;
  vehicleType: VehicleTypeId;
  weaponId: PrimaryWeaponId;
  ready: boolean;
  isHost: boolean;
}

export interface LobbySettings {
  difficulty: DifficultyId;
  durationMinutes: number;
}

export interface LobbyStateSnapshot {
  roomCode: string;
  roomId: string;
  phase: LobbyPhase;
  hostSessionId: string;
  settings: LobbySettings;
  players: LobbyPlayerInfo[];
}

export interface LobbyUpdatePlayerPayload {
  name?: string;
  vehicleType?: VehicleTypeId;
  weaponId?: PrimaryWeaponId;
  ready?: boolean;
}

export interface LobbyUpdateSettingsPayload {
  difficulty?: DifficultyId;
  durationMinutes?: number;
}

export interface LobbyMatchStartedPayload {
  roomCode: string;
  difficulty: DifficultyId;
  durationMinutes: number;
}

export interface RoomLookupResponse {
  found: boolean;
  roomId?: string;
  roomCode?: string;
  players?: number;
  maxPlayers?: number;
  phase?: LobbyPhase;
  error?: string;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}

export function sanitizePlayerName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') {
    return fallback;
  }
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : fallback;
}
