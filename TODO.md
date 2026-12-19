# NASWebTS TODO

Last reviewed: 2026-12-19

## Status Note (2026-12-19)

- PR #1 "Improve file explorer UI/UX" (`claude/ui-ux-improvements`) was verified (frontend lint/typecheck/build, backend tests 13/13, backend smoke test) and merged into `master` on 2026-12-19.
- P0 security items below are being worked on in the `claude/todo-hardening` branch; check that branch before starting duplicate work. This note only records status on `master` and does not change the checkboxes.

## P0 - Security And Remote Deployment

- [ ] Replace naive path containment checks with a shared safe-path helper that uses `path.resolve`, `path.relative`, and explicit root-boundary validation for files, trash, logs, restore metadata, rename targets, and uploads.
- [ ] Validate all backend request bodies/query params with DTOs or schemas: file path, folder name, rename target, restore file name, bulk path arrays, log path, line count, user role, and system config values.
- [ ] Remove JWT tokens from OAuth callback URLs. Move login state to secure, httpOnly, sameSite cookies or another flow that does not leak tokens through browser history, logs, or referrers.
- [ ] Add production CORS/origin configuration for remote access. Support explicit allowed origins instead of a single localhost-derived value.
- [ ] Add upload limits and safety controls: max file size, max file count, allowed/blocked names, reserved names, duplicate strategy, and clear error responses.
- [ ] Stream uploads to disk or a temporary file when files can be large. Current upload uses memory-backed Multer buffers and `fs.writeFile`.
- [ ] Add rate limiting and request-size limits for auth, upload/download, logs, and frontend log ingestion endpoints.
- [ ] Protect frontend log ingestion from unauthenticated spam or very large payloads.

## P1 - Correctness And Reliability

- [ ] Add focused backend tests for path traversal, trash permanent delete, restore metadata, duplicate restore names, rename edge cases, Korean filenames, and missing files.
- [ ] Make bulk delete/restore/download APIs first-class backend endpoints with partial-failure reporting instead of many client-side sequential requests.
- [x] Make recent files include enough path metadata to open/download files outside the current directory.
- [ ] Replace sync filesystem calls in request paths with async equivalents where practical, especially logs and large directory traversal.
- [ ] Bound `getRecentFiles` traversal for very large NAS roots with pagination, max depth, cancellation, or an index/cache.
- [ ] Store users/config in a more robust persistence layer or add file locking/atomic writes to avoid JSON corruption under concurrent requests.
- [ ] Validate `JWT_SECRET`, Google OAuth settings, `ROOT_PATH`, ports, log retention, and admin emails at startup.
- [ ] Ensure Docker Compose passes all required OAuth/JWT/frontend env vars and mounts persistent `data/` and `logs/` volumes, not only `nas-storage`.

## P2 - Frontend UX And Maintainability

- [ ] Split `FileExplorer.tsx` into smaller hooks/components for query loading, mutations, toolbar, grid/list views, downloads, and dialogs.
  - Partly done (2026-12-18): upload queue, view/sort preferences, item menu, name dialog, sort menu and empty state are separate; queries/mutations and the toolbar still live in `FileExplorer.tsx`.
- [x] Add clear loading, disabled, success, and partial-failure states for uploads, downloads, delete, restore, and rename.
- [x] Replace browser `confirm`/`alert` calls with MUI dialogs/snackbars for consistent UX and accessibility.
- [x] Use the configured backend URL for direct single-file downloads instead of hardcoded `http://localhost:4000`.
- [ ] Add virtualization or `content-visibility` for large directories.
- [x] Persist user preferences such as grid/list view and sort order with versioned localStorage data.
- [ ] Improve keyboard accessibility for file selection, open, menu, rename, delete, restore, and upload actions.
  - Partly done (2026-12-18): items are focusable; Enter opens, Space selects, Shift+F10/context menu opens actions, F2 renames, Delete moves to Trash, Ctrl/Cmd+A selects all, Esc clears. Arrow-key movement between items is still missing.
- [x] Use `Intl.DateTimeFormat` and `Intl.NumberFormat` for file dates and sizes instead of ad hoc formatting.

## P3 - Observability And Operations

- [ ] Add structured audit logs for user identity, action, safe relative path, outcome, duration, and request correlation ID.
- [ ] Ensure logs do not include secrets, bearer tokens, full local absolute paths, or oversized frontend payloads.
- [ ] Add health endpoints for backend readiness, storage root accessibility, writable data/log directories, and OAuth config presence.
- [ ] Document remote deployment steps for Mac mini usage: reverse proxy/HTTPS, firewall, Docker volumes, backup, restart, and environment templates.
- [ ] Add CI commands for frontend lint/build and backend test/build.

## UI/UX Pass (2026-12-18, branch `claude/ui-ux-improvements`)

- Single-file download now goes through the authenticated API client (it used `window.open` without the token, so the backend returned 401).
- Recent view returns each file's root-relative `path`, so files there can be downloaded and shown in their folder.
- Delete in Files says "Move to Trash" (it never was permanent); Trash says "Delete permanently". Rename has its own dialog prefilled with the current name.
- Uploads run one at a time with "n of m" progress and a summary of failures.
- Login and OAuth callback render without the app shell; protected pages wait for auth instead of firing requests that return 401; sign-in returns to the page you came from; an expired session sends you to sign in.
- Guests no longer see upload/new folder/rename/delete actions that the backend rejects.
- Added filter, sort (folders first), persisted grid/list view, list select-all, right-click menu, file-type icons, empty/error states with retry.

## Current Verification Notes

- [x] 2026-12-18 (`claude/ui-ux-improvements`): `cd frontend && npm run lint` clean, `npx tsc --noEmit` clean, `npm run build` passed; `cd backend && npm test -- --runInBand` 13/13 passed (incl. new `files.service.recent.spec.ts`), `npm run build` passed.
- [x] 2026-12-18: Smoke-ran the built backend against a temp root: `/api/files/recent` returns `path` (Korean names OK); `/api/files/download` without the bearer token returns 401, confirming why the old `window.open` download failed.
- [ ] Not yet checked in a real browser (no browser available in the agent environment): layout on desktop/mobile, drag-select, drop upload, dark mode.
- [ ] Backend `npx eslint src` already reported ~36 errors in `files.service.ts` before this branch (prettier, `any`, require-await); left as is.
- [ ] CORS does not expose `Content-Disposition`, so the browser cannot read server file names; the client falls back to the item name (single file) or `download_<time>.zip`.

- [x] Ran `cd frontend && npm run lint`; fixed the reported lint errors/warnings in touched frontend files.
- [x] Ran `cd backend && npm test -- --runInBand`; fixed missing provider mocks in basic Nest specs.
- [x] Ran `cd backend && npm run build`; Nest build passed.
- [x] Ran `cd frontend && npm run build`; Next build passed on `next@16.2.7`.
- [x] Ran `cd frontend && npm audit --audit-level=moderate`; frontend audit reports 0 vulnerabilities after dependency updates and `postcss` override.
