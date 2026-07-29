/**
 * Zentraler HTTP-Upgrade-Router für mehrere WebSocket-Endpunkte.
 * @param {import("http").Server} server
 * @param {{ path: string, wss: import("ws").WebSocketServer }[]} routes
 */
export function attachWebSocketRoutes(server, routes) {
  server.on("upgrade", (req, socket, head) => {
    let pathname;
    try {
      pathname = new URL(req.url, "http://localhost").pathname;
    } catch {
      socket.destroy();
      return;
    }
    const route = routes.find((r) => r.path === pathname);
    if (!route) {
      socket.destroy();
      return;
    }
    route.wss.handleUpgrade(req, socket, head, (ws) => {
      route.wss.emit("connection", ws, req);
    });
  });
}
