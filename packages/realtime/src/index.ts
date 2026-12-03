/**
 * @agenix/realtime — WebSocket lifecycle. `ws` (established, Node + Bun compatible). Transport/business separated.
 * No reinvented WebSocket.
 */

import { WebSocketServer, WebSocket, type RawData } from "ws";

export interface RealtimeServer {
  close(): Promise<void>;
  broadcast(data: string): void;
}

/** Create a `ws` WebSocket server with lifecycle. */
export function createWebSocketServer(
  options: { port?: number; path?: string; noServer?: boolean },
  handlers: {
    onConnection?: (ws: WebSocket) => void;
    onMessage?: (ws: WebSocket, data: RawData) => void;
    onClose?: (ws: WebSocket) => void;
  } = {},
): { server: WebSocketServer; close: () => Promise<void>; broadcast: (data: string) => void } {
  const wss = new WebSocketServer(
    options.port !== undefined ? { port: options.port } : { noServer: options.noServer ?? true },
  );
  wss.on("connection", (ws) => {
    handlers.onConnection?.(ws);
    ws.on("message", (data) => handlers.onMessage?.(ws, data));
    ws.on("close", () => handlers.onClose?.(ws));
  });
  return {
    server: wss,
    close: () => new Promise<void>((resolve) => wss.close(() => resolve())),
    broadcast: (data: string) => {
      for (const client of wss.clients) if (client.readyState === WebSocket.OPEN) client.send(data);
    },
  };
}

/** Notification publisher separated from transport. */
export class NotificationPublisher {
  constructor(private readonly broadcastFn: (data: string) => void) {}
  notify(channel: string, payload: unknown): void {
    this.broadcastFn(JSON.stringify({ channel, payload }));
  }
}

export { WebSocketServer, WebSocket };
