import type { GatewayMetadata } from '@nestjs/websockets';

/**
 * For all gateways, which share one server. Each player's copy of a message is compressed on its own,
 * so only the large ones are: they are rare. The small window and memory make it some 100 KB of
 * memory for a player instead of 300.
 */
export const SOCKET_OPTIONS: GatewayMetadata = {
  maxHttpBufferSize: 10_000,
  perMessageDeflate: {
    threshold: 1024,
    serverNoContextTakeover: true,
    clientNoContextTakeover: true,
    serverMaxWindowBits: 13,
    zlibDeflateOptions: { memLevel: 7 },
  },
};
