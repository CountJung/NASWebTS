# Deploying NASWebTS on a remote machine (e.g. a Mac mini)

NASWebTS exposes files on the host, so treat it as a private admin surface: put it behind HTTPS and keep the backend and frontend ports off the public internet.

## 1. Configure

1. Copy `backend/.env.example` to `backend/.env` and fill in:
   - `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` (e.g. `https://nas.example.com/api/auth/google/callback`; add the same URL in Google Cloud Console).
   - `JWT_SECRET`: a long random string (`openssl rand -base64 48`).
   - `ADMIN_EMAILS`: your Google account(s).
   - `FRONTEND_URL`: the public URL of the web app (e.g. `https://nas.example.com`). Add other origins to `CORS_ORIGINS` if needed.
   - `MAX_UPLOAD_SIZE_MB` if you want an upload limit (unset = no limit).
   - `TRUST_PROXY=true` when running behind a reverse proxy, so rate limits and audit logs see real client IPs.
2. Set `NEXT_PUBLIC_BACKEND_URL` (shell or a root `.env` file next to `docker-compose.yml`) to the URL browsers use to reach the backend API, e.g. `https://nas.example.com`. It is compiled into the frontend at build time, so rebuild after changing it.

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

## 3. HTTPS and reverse proxy

Serve both apps from one HTTPS origin, routing `/api` to the backend. Example `Caddyfile`:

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

- Allow only 443 (and 80 for certificate renewal) from outside; keep 3000/4000 bound to localhost or blocked.
- On macOS, enable the application firewall and "Stealth mode" (System Settings > Network > Firewall).

## 5. Backups

Back up `nas-storage/` and `backend-data/` regularly (Time Machine, `restic`, or `rsync` to another disk). `backend-logs/` is optional. Items in Trash live in `nas-storage/.trash` until deleted permanently.

## 6. Restart and updates

- Containers use `restart: always`; on a Mac, set Docker Desktop to start at login.
- Update: `git pull && docker compose up -d --build`.
- After changing ports in Settings, restart both servers.
