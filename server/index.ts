import { pathToFileURL } from 'node:url';
import { Server, defineRoom } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { SPIKE_DEFAULT_PORT, SPIKE_ROOM_NAME } from '../src/net/spikeProtocol';
import { ConvoySpikeRoom } from './rooms/ConvoySpikeRoom';

export function createSpikeServer(): Server {
  const server = new Server({
    transport: new WebSocketTransport({
      pingInterval: 5000,
      pingMaxRetries: 3,
    }),
    greet: false,
    express: (app) => {
      app.get('/health', (_req: unknown, res: { json: (body: unknown) => void }) => {
        res.json({ ok: true, room: SPIKE_ROOM_NAME });
      });
    },
  });

  server.define(SPIKE_ROOM_NAME, ConvoySpikeRoom);
  return server;
}

export const spikeRoomDefinition = defineRoom(ConvoySpikeRoom);

const isDirectEntry =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectEntry) {
  const port = Number(process.env.PORT ?? SPIKE_DEFAULT_PORT);
  const server = createSpikeServer();
  void server.listen(port, '0.0.0.0').then(() => {
    console.log(
      `[Survive The-mid] Colyseus Mabar Spike aktif di ws://0.0.0.0:${port} (room: ${SPIKE_ROOM_NAME})`,
    );
  });
}
