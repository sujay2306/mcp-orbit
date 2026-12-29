---
description: "Run mcp-orbit as a shared MCP gateway for your team with Docker or Node.js, with auth tokens and a persistent SQLite database."
---

# Deploy

## Docker Compose

```bash
git clone https://github.com/sujay2306/mcp-orbit && cd mcp-orbit
ORBIT_ADMIN_TOKEN="$(openssl rand -hex 24)" docker compose -f docker/docker-compose.yaml up -d
```

Compose publishes the port on `127.0.0.1` only. To let other machines connect, add `ORBIT_BIND=0.0.0.0` and always
set `ORBIT_ADMIN_TOKEN` with it.

Data is kept in the `orbit-data` volume. Set `ORBIT_PUBLIC_URL` if you will sign in to OAuth servers.

## Docker

```bash
docker build -f docker/Dockerfile -t mcp-orbit .
docker run -d -p 8080:8080 -v orbit-data:/data \
  -e ORBIT_ADMIN_TOKEN=... -e ORBIT_PUBLIC_URL=https://orbit.example.com \
  mcp-orbit
```

## Notes

- **stdio servers run inside the gateway's container or host.** Their commands (`npx`, `uvx`, binaries) must be
  installed there. The image has Node and `npx`. For Python servers, extend the image with `uv`.
- **Put TLS in front.** Use a reverse proxy (Caddy, nginx, a cloud load balancer) for HTTPS.
- **Back up `orbit.db`.** It holds server configs including secrets, OAuth tokens and client token hashes. Keep it
  readable only by the gateway user.
