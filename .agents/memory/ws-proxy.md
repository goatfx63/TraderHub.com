---
name: WebSocket Proxy Path Routing
description: How to route WebSocket connections through the Replit shared reverse proxy.
---

**Rule:** Add `/ws` (or any WS path) explicitly to the `paths` array in the API server's `artifact.toml` service block.

**Why:** The shared reverse proxy routes traffic by path prefix. By default, the API server only declares `paths = ["/api"]`. WebSocket connections to `/ws` are NOT forwarded to port 8080 — the proxy drops them. This causes the WS client to fail silently (no upgrade response) and show "Connecting..." forever.

**How to apply:**
```toml
[[services]]
localPort = 8080
name = "API Server"
paths = ["/api", "/ws"]
```

Use `verifyAndReplaceArtifactToml` to update — never edit artifact.toml directly.

The WS server URL in the browser client should be constructed as:
```js
const WS_URL = `${protocol}//${host}${BASE_URL.replace(/\/$/, '')}/ws`;
```
where `BASE_URL` is `import.meta.env.BASE_URL` from Vite (handles path-prefixed deployments).
