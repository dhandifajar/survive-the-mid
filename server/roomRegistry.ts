import {
  CONVOY_MAX_PLAYERS,
  ROOM_CODE_CHARS,
  ROOM_CODE_LENGTH,
  normalizeRoomCode,
  type LobbyPhase,
} from '../src/net/convoyProtocol';

export interface RoomRegistryEntry {
  roomCode: string;
  roomId: string;
  players: number;
  maxPlayers: number;
  phase: LobbyPhase;
}

const roomsByCode = new Map<string, RoomRegistryEntry>();

function generateCode(): string {
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i += 1) {
    const idx = Math.floor(Math.random() * ROOM_CODE_CHARS.length);
    code += ROOM_CODE_CHARS[idx];
  }
  return code;
}

export function allocateRoomCode(roomId: string): string {
  let code = generateCode();
  let guard = 0;
  while (roomsByCode.has(code) && guard < 100) {
    code = generateCode();
    guard += 1;
  }
  roomsByCode.set(code, {
    roomCode: code,
    roomId,
    players: 0,
    maxPlayers: CONVOY_MAX_PLAYERS,
    phase: 'lobby',
  });
  return code;
}

export function updateRoomListing(
  rawCode: string,
  patch: Partial<Pick<RoomRegistryEntry, 'players' | 'phase'>>,
): void {
  const code = normalizeRoomCode(rawCode);
  const entry = roomsByCode.get(code);
  if (!entry) {
    return;
  }
  if (typeof patch.players === 'number') {
    entry.players = patch.players;
  }
  if (patch.phase) {
    entry.phase = patch.phase;
  }
}

export function unregisterRoomCode(rawCode: string): void {
  const code = normalizeRoomCode(rawCode);
  roomsByCode.delete(code);
}

export function lookupRoomByCode(rawCode: string): RoomRegistryEntry | null {
  const code = normalizeRoomCode(rawCode);
  if (code.length === 0) {
    return null;
  }
  return roomsByCode.get(code) ?? null;
}
