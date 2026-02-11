const DEFAULT_BASE_PATH = "/ws/audio";

function normalizeBasePath(basePath) {
  if (!basePath) {
    return DEFAULT_BASE_PATH;
  }
  return basePath.startsWith("/") ? basePath : `/${basePath}`;
}

export function buildWebSocketUrl({ basePath, host, port } = {}) {
  if (typeof location === "undefined") {
    throw new Error("location is not available in this environment");
  }

  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  const finalHost = host || location.hostname;
  const path = normalizeBasePath(basePath);
  if (port === undefined || port === null || port === "") {
    return `${protocol}//${finalHost}${path}`;
  }
  return `${protocol}//${finalHost}:${port}${path}`;
}

export function createWebSocket({ url, basePath, host, port } = {}) {
  const finalUrl = url ?? buildWebSocketUrl({ basePath, host, port });
  return new WebSocket(finalUrl);
}
