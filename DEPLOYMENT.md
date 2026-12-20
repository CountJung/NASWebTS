# Deploying NASWebTS on a Synology NAS (LAN access, Google sign-in)

The intended deployment is a Synology NAS on your home network, reached over
the LAN (for example `http://<nas-ip>:3000`) with Google sign-in as the
authentication layer. The frontend (3000) and backend (4000) ports are
published on the LAN on purpose; do not forward them from the router to the
public internet. If you later want remote access, use the HTTPS reverse
proxy or tunnel options in section 3 instead of opening the ports directly.

## 1. Configure

1. Copy `backend/.env.example` to `backend/.env` and fill in:
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`. Google only accepts HTTPS redirect URIs (localhost is the only http exception) and rejects raw IP hosts, so even for LAN use the callback must go through an HTTPS domain. The DSM reverse proxy (Control Panel > Login Portal > Advanced > Reverse Proxy) routes by hostname, not by path, so it cannot forward only `/api` on your main DDNS name. Give the backend its own hostname instead, e.g. source `https://nasweb.<your-domain>.synology.me:443` -> destination `http://localhost:4000` (Synology DDNS provides a wildcard record, and the certificate needs a matching wildcard SAN, `*.<your-domain>.synology.me`). Then set `GOOGLE_CALLBACK_URL=https://nasweb.<your-domain>.synology.me/api/auth/google/callback` and register the same URL in Google Cloud Console. Day-to-day app access can still be over the LAN.
     Note: this hostname proxies the whole backend, so every `/api` endpoint becomes reachable from the internet (sign-in is still required, and rate limits apply). If you want only the callback exposed, put a path-aware proxy (Caddy/nginx container) in front instead of the DSM rule.
   - `JWT_SECRET`: a long random string (`openssl rand -base64 48`).
   - `ADMIN_EMAILS`: your Google account(s).
   - `FRONTEND_URL`: the URL of the web app as browsers reach it (e.g. `http://<nas-ip>:3000` on the LAN). Add other origins to `CORS_ORIGINS` if needed.
   - `MAX_UPLOAD_SIZE_MB` if you want an upload limit (unset = no limit).
   - `TRUST_PROXY=true` when running behind a reverse proxy, so rate limits and audit logs see real client IPs.
   - `COOKIE_SECURE` (default `auto`): the sign-in session is an httpOnly cookie on the backend host. On plain-HTTP LAN access it cannot be marked Secure; `auto` marks it Secure automatically when the request arrives over HTTPS (with `TRUST_PROXY=true` behind a proxy). The frontend and backend must be the same site (same host name or the same registrable domain, ports don't matter), which holds for `http://<nas-ip>:3000` with `http://<nas-ip>:4000` and for a single HTTPS origin.
2. Set `NEXT_PUBLIC_BACKEND_URL` (shell or a root `.env` file next to `docker-compose.yml`) to the URL browsers use to reach the backend API, e.g. `http://<nas-ip>:4000` on the LAN. It is compiled into the frontend at build time, so rebuild after changing it.

The backend checks these settings at startup and refuses to start with a clear list of problems.

## 2. Run with Docker Compose

```bash
docker compose up -d --build
docker compose ps          # backend should become "healthy"
curl http://localhost:4000/api/health
```

Volumes on the host:

| Folder | Contents |
| --- | --- |
| `./nas-storage` | Your files (and `.trash`) |
| `./backend-data` | `users.json` (accounts and roles) |
| `./backend-logs` | Application, error and audit logs |

Symbolic links inside `nas-storage` are followed when you open, download or upload through a folder path, so a link to another disk works like a normal folder. The Recent view does not follow symlinked folders while scanning (to avoid loops), so files reached only through a link do not appear in Recent.

## 3. Optional: HTTPS and reverse proxy for remote access

LAN access still needs the callback hostname above, but no reverse proxy
for the app itself. For access from
outside the LAN, serve both apps from one HTTPS origin, routing `/api` to
the backend. Example `Caddyfile`:

```
nas.example.com {
  handle /api/* {
    reverse_proxy localhost:4000
  }
  handle {
    reverse_proxy localhost:3000
  }
}
```

With this layout set `FRONTEND_URL=https://nas.example.com` and `NEXT_PUBLIC_BACKEND_URL=https://nas.example.com`. Large uploads stream through the proxy; raise the proxy's body size limit if it has one (nginx: `client_max_body_size`).

Alternatives without opening ports: Tailscale (private network) or Cloudflare Tunnel.

## 4. Firewall

- LAN use: allow 3000/4000 from your LAN only (Synology Control Panel > Security > Firewall), and never forward them on the router.
- Remote use behind a reverse proxy: allow only 443 (and 80 for certificate renewal) from outside; keep 3000/4000 blocked from the internet.

## 5. Backups

Back up `nas-storage/` and `backend-data/` regularly (Time Machine, `restic`, or `rsync` to another disk). `backend-logs/` is optional. Items in Trash live in `nas-storage/.trash` until deleted permanently.

## 6. Restart and updates

- Containers use `restart: always`; on Synology, enable auto-restart for the Container Manager project.
- Update: `git pull && docker compose up -d --build`.
- After changing ports in Settings, restart both servers.
