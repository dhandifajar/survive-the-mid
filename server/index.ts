import { pathToFileURL } from 'node:url';
import { Server, defineRoom } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import {
  CONVOY_DEFAULT_PORT,
  CONVOY_ROOM_NAME,
  type RoomLookupResponse,
} from '../src/net/convoyProtocol';
import { SPIKE_ROOM_NAME } from '../src/net/spikeProtocol';
import { lookupRoomByCode } from './roomRegistry';
import { ConvoyRoom } from './rooms/ConvoyRoom';
import { ConvoySpikeRoom } from './rooms/ConvoySpikeRoom';

interface MiniReq {
  params: { code?: string };
}

interface MiniRes {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => MiniRes;
  json: (body: unknown) => void;
}

export function createGameServer(): Server {
  const server = new Server({
    transport: new WebSocketTransport({
      pingInterval: 5000,
      pingMaxRetries: 3,
    }),
    greet: false,
    express: (app) => {
      app.get('/health', (_req: unknown, res: MiniRes) => {
        res.json({ ok: true, rooms: [CONVOY_ROOM_NAME, SPIKE_ROOM_NAME] });
      });

      app.get('/api/rooms/:code', (req: MiniReq, res: MiniRes) => {
        res.setHeader('Access-Control-Allow-Origin', '*');
        const entry = lookupRoomByCode(req.params.code ?? '');
        if (!entry) {
          const body: RoomLookupResponse = {
            found: false,
            error: 'Kode room tidak ditemukan.',
          };
          res.status(404).json(body);
          return;
        }
        const body: RoomLookupResponse = {
          found: true,
          roomId: entry.roomId,
          roomCode: entry.roomCode,
          players: entry.players,
          maxPlayers: entry.maxPlayers,
          phase: entry.phase,
        };
        res.json(body);
      });
    },
  });

  server.define(CONVOY_ROOM_NAME, ConvoyRoom);
  server.define(SPIKE_ROOM_NAME, ConvoySpikeRoom);
  return server;
}

export const createSpikeServer = createGameServer;
export const convoyRoomDefinition = defineRoom(ConvoyRoom);
export const spikeRoomDefinition = defineRoom(ConvoySpikeRoom);

const isDirectEntry =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectEntry) {
  const port = Number(process.env.PORT ?? CONVOY_DEFAULT_PORT);
  const server = createGameServer();
  void server.listen(port, '0.0.0.0').then(() => {
    console.log(
      `[Survive The-mid] Server Colyseus aktif di ws://0.0.0.0:${port} (rooms: ${CONVOY_ROOM_NAME}, ${SPIKE_ROOM_NAME})`,
    );
  });
}
