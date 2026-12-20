# NASWebTS TODO

Last reviewed: 2026-12-19

## Status Note (2026-12-19)

- PR #1 "Improve file explorer UI/UX" (`claude/ui-ux-improvements`) was verified (frontend lint/typecheck/build, backend tests 13/13, backend smoke test) and merged into `master` on 2026-12-19.
- PR #2 (`claude/todo-hardening`) implements the P0 security items and most P1/P3 items below; the checkboxes and "Done" notes reflect that branch. Items still open are left unchecked.

## P0 - Security And Remote Deployment

- [x] Replace naive path containment checks with a shared safe-path helper that uses `path.resolve`, `path.relative`, and explicit root-boundary validation for files, trash, logs, restore metadata, rename targets, and uploads.
  - Done 2026-12-19: `backend/src/common/safe-path.ts` (`resolveInside`, `isInside`, `assertSafeName`) used for files, trash, restore metadata, rename, uploads and logs.
- [x] Validate all backend request bodies/query params with DTOs or schemas: file path, folder name, rename target, restore file name, bulk path arrays, log path, line count, user role, and system config values.
  - Done 2026-12-19: global `ValidationPipe` (whitelist) with DTOs in `files.dto.ts`, `users.dto.ts`, `system.dto.ts`, `logs.dto.ts`, `auth.dto.ts`.
- [ ] Remove JWT tokens from OAuth callback URLs. Move login state to secure, httpOnly, sameSite cookies or another flow that does not leak tokens through browser history, logs, or referrers.
  - Partly done 2026-12-19: the OAuth redirect now carries a 60-second single-use code that the frontend exchanges at `POST /api/auth/exchange`, so the JWT never appears in a URL. The token is still kept in `localStorage`; moving to httpOnly cookies is a deployment decision (same-site vs. cross-site setup).
  - What the cookie switch would take (decision pending, 2026-12-20): `POST /api/auth/exchange` sets an `httpOnly`, `SameSite=Lax` cookie instead of returning the token; `JwtStrategy` reads that cookie; the frontend calls the API with `withCredentials` and stops using `localStorage`; logout becomes a backend call that clears the cookie; state-changing requests need CSRF protection (e.g. a double-submit token header); download tickets keep working unchanged. On the LAN setup (`http://<nas-ip>:3000` and `:4000`) the cookie cannot be `Secure` because there is no HTTPS, and frontend and backend count as the same site, so `SameSite=Lax` works. If the frontend is ever served from a different site than the API, the cookie needs `SameSite=None; Secure`, i.e. HTTPS on both.
- [x] Add production CORS/origin configuration for remote access. Support explicit allowed origins instead of a single localhost-derived value.
  - Done 2026-12-19: `FRONTEND_URL` and `CORS_ORIGINS` accept comma-separated origins; `Content-Disposition` is exposed for downloads.
- [x] Add upload limits and safety controls: max file size, max file count, allowed/blocked names, reserved names, duplicate strategy, and clear error responses.
  - Done 2026-12-19: `MAX_UPLOAD_SIZE_MB` (unset = no limit), one file per request, name validation (reserved names, invalid characters, length), never overwrites (numbered duplicates), 413/400/409 errors.
- [x] Stream uploads to disk or a temporary file when files can be large. Current upload uses memory-backed Multer buffers and `fs.writeFile`.
  - Done 2026-12-19: Multer disk storage in `UPLOAD_TMP_DIR` (default OS temp), moved into place (copy fallback across devices), temp file always removed.
- [x] Add rate limiting and request-size limits for auth, upload/download, logs, and frontend log ingestion endpoints.
  - Done 2026-12-19: `@nestjs/throttler` (600/min default, 20/min auth, 30/min browser logs), JSON body limit 1 MB.
- [x] Protect frontend log ingestion from unauthenticated spam or very large payloads.
  - Done 2026-12-19: DTO size limits, rate limit, single-line sanitising, query strings stripped from logged URLs. Still public so pre-login errors can be reported.

## P1 - Correctness And Reliability

- [x] Add focused backend tests for path traversal, trash permanent delete, restore metadata, duplicate restore names, rename edge cases, Korean filenames, and missing files.
  - Done 2026-12-19: `safe-path.spec.ts`, `files.service.fs.spec.ts` (real temp folders), `app-config.spec.ts`, auth code exchange tests.
- [x] Make bulk delete/restore/download APIs first-class backend endpoints with partial-failure reporting instead of many client-side sequential requests.
  - Done 2026-12-19: `POST /files/delete-multiple` and `/files/restore-multiple` return `{ succeeded, failed[] }`; the UI reports partial failures. ZIP download validates all paths first.
- [x] Make recent files include enough path metadata to open/download files outside the current directory.
- [x] Replace sync filesystem calls in request paths with async equivalents where practical, especially logs and large directory traversal.
  - Done 2026-12-19: `FilesService` and the log viewer (`SystemService.listLogFiles/readLogTail`) use `fs/promises`. Startup-only reads of `users.json`/`.env` stay synchronous.
- [x] Bound `getRecentFiles` traversal for very large NAS roots with pagination, max depth, cancellation, or an index/cache.
  - Done 2026-12-19: depth 32, 50,000 entries, top-20 kept while walking, symlinked folders not followed.
- [x] Store users/config in a more robust persistence layer or add file locking/atomic writes to avoid JSON corruption under concurrent requests.
  - Done 2026-12-19 (atomic writes): `users.json` and `.env` files are written to a temp file and renamed. A database is still an option if multiple backend instances are ever needed.
- [x] Validate `JWT_SECRET`, Google OAuth settings, `ROOT_PATH`, ports, log retention, and admin emails at startup.
  - Done 2026-12-19: `backend/src/config/app-config.ts` (`validateEnv`) fails startup with a list of problems; warns on short JWT secrets and empty ADMIN_EMAILS.
- [x] Ensure Docker Compose passes all required OAuth/JWT/frontend env vars and mounts persistent `data/` and `logs/` volumes, not only `nas-storage`.
  - Done 2026-12-19: `env_file: backend/.env`, `backend-data`/`backend-logs` volumes, health check, `NEXT_PUBLIC_BACKEND_URL` build arg.

## P2 - Frontend UX And Maintainability

- [ ] Split `FileExplorer.tsx` into smaller hooks/components for query loading, mutations, toolbar, grid/list views, downloads, and dialogs.
  - Partly done (2026-12-18): upload queue, view/sort preferences, item menu, name dialog, sort menu and empty state are separate; queries/mutations and the toolbar still live in `FileExplorer.tsx`.
- [x] Add clear loading, disabled, success, and partial-failure states for uploads, downloads, delete, restore, and rename.
- [x] Replace browser `confirm`/`alert` calls with MUI dialogs/snackbars for consistent UX and accessibility.
- [x] Use the configured backend URL for direct single-file downloads instead of hardcoded `http://localhost:4000`.
- [x] Add virtualization or `content-visibility` for large directories.
  - Done 2026-12-19 (grid): cards use `content-visibility: auto`. Table rows can't use it; true virtualization for the list view is still open if folders reach many thousands of items.
- [x] Persist user preferences such as grid/list view and sort order with versioned localStorage data.
- [x] Improve keyboard accessibility for file selection, open, menu, rename, delete, restore, and upload actions.
  - Partly done (2026-12-18): items are focusable; Enter opens, Space selects, Shift+F10/context menu opens actions, F2 renames, Delete moves to Trash, Ctrl/Cmd+A selects all, Esc clears. Arrow keys/Home/End move between items (Shift+Arrow extends the selection) since 2026-12-19.
- [x] Use `Intl.DateTimeFormat` and `Intl.NumberFormat` for file dates and sizes instead of ad hoc formatting.

## P3 - Observability And Operations

- [x] Add structured audit logs for user identity, action, safe relative path, outcome, duration, and request correlation ID.
  - Done 2026-12-19: audit JSON lines now include `requestId` (also returned as `X-Request-Id`), new names and restored file names, and the uploaded file's real name and size.
- [ ] Ensure logs do not include secrets, bearer tokens, full local absolute paths, or oversized frontend payloads.
  - Partly done 2026-12-19: audit entries record only error codes for internal errors (no absolute paths), browser log URLs drop query strings, browser log text is length-capped and single-line. Nest's own error log still prints stack traces with server paths.
- [x] Add health endpoints for backend readiness, storage root accessibility, writable data/log directories, and OAuth config presence.
  - Done 2026-12-19: public `GET /api/health` (storage, data and log folders writable, OAuth configured); 503 when not ready.
- [x] Document remote deployment steps for Mac mini usage: reverse proxy/HTTPS, firewall, Docker volumes, backup, restart, and environment templates.
  - Done 2026-12-19: `DEPLOYMENT.md`.
- [x] Add CI commands for frontend lint/build and backend test/build.
  - Done 2026-12-19: `.github/workflows/ci.yml` (backend test+build, frontend lint+build).

## Follow-ups (2026-12-20, branch `claude/download-streaming`)

- [x] Downloads no longer go through a blob in page memory. `POST /api/files/download-ticket` returns a one-time link (60 s, single use, bound to the requested paths and the signed-in user for the audit log); the browser downloads from `GET /api/files/stream` with its own download manager. Large files stream to disk.
- [x] Folder and file names that merely start with two dots (e.g. `..foo`) were rejected as path traversal by `isInside`; now only a whole `..` segment counts as leaving the root. Covered by `safe-path.spec.ts` and `files.service.fs.spec.ts`.
- [x] Documented in `DEPLOYMENT.md` that Recent does not follow symlinked folders while direct paths do.

## UI/UX Pass (2026-12-18, branch `claude/ui-ux-improvements`)

- Single-file download now goes through the authenticated API client (it used `window.open` without the token, so the backend returned 401).
- Recent view returns each file's root-relative `path`, so files there can be downloaded and shown in their folder.
- Delete in Files says "Move to Trash" (it never was permanent); Trash says "Delete permanently". Rename has its own dialog prefilled with the current name.
- Uploads run one at a time with "n of m" progress and a summary of failures.
- Login and OAuth callback render without the app shell; protected pages wait for auth instead of firing requests that return 401; sign-in returns to the page you came from; an expired session sends you to sign in.
- Guests no longer see upload/new folder/rename/delete actions that the backend rejects.
- Added filter, sort (folders first), persisted grid/list view, list select-all, right-click menu, file-type icons, empty/error states with retry.

## Current Verification Notes

- [x] 2026-12-19 (`claude/todo-hardening`): backend `npm test -- --runInBand` 85/85, `npm run build` OK; frontend `npm run lint`, `npx tsc --noEmit`, `npm run build` OK.
- [x] 2026-12-19: Smoke-ran the built backend: traversal 400, invalid names 400, unknown role 400, Korean upload kept its name, 2 MB upload over a 1 MB limit 413 with the temp file removed, CORS exposes `Content-Disposition` with an RFC 6266 file name, `/api/health` OK, browser log endpoint 429 after 30/min with newlines flattened, bulk delete reports partial failure, trash lists `originalPath`.
- [ ] Not checked in a real browser or with real Google OAuth (no browser or Google credentials in the agent environment).

- [x] 2026-12-18 (`claude/ui-ux-improvements`): `cd frontend && npm run lint` clean, `npx tsc --noEmit` clean, `npm run build` passed; `cd backend && npm test -- --runInBand` 13/13 passed (incl. new `files.service.recent.spec.ts`), `npm run build` passed.
- [x] 2026-12-18: Smoke-ran the built backend against a temp root: `/api/files/recent` returns `path` (Korean names OK); `/api/files/download` without the bearer token returns 401, confirming why the old `window.open` download failed.
- [ ] Not yet checked in a real browser (no browser available in the agent environment): layout on desktop/mobile, drag-select, drop upload, dark mode.
- [x] Backend `npx eslint src` reported ~36 errors in `files.service.ts`; resolved by the 2026-12-19 rewrite. Pre-existing lint errors remain elsewhere (e.g. winston format in `app.module.ts`).
- [x] CORS now exposes `Content-Disposition` (2026-12-19), so downloads keep the server file name.

- [x] Ran `cd frontend && npm run lint`; fixed the reported lint errors/warnings in touched frontend files.
- [x] Ran `cd backend && npm test -- --runInBand`; fixed missing provider mocks in basic Nest specs.
- [x] Ran `cd backend && npm run build`; Nest build passed.
- [x] Ran `cd frontend && npm run build`; Next build passed on `next@16.2.7`.
- [x] Ran `cd frontend && npm audit --audit-level=moderate`; frontend audit reports 0 vulnerabilities after dependency updates and `postcss` override.
