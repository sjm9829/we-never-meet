# We Never Meet Server DB Activation

Status: operations/maintenance stage active; server static hosting active; local SQLite DB live; near-realtime sync active; nickname password auth active; manual DB backup ready; daily backup timer active; write transactions hardened; expense split participant capture live; owner multi-room switching fixed; visible switch button live; realtime reopen regression fixed; profile rename and local month navigation live
Updated: 2026-07-12

## Current State

- Server-local SQLite persistence is implemented.
- `wnm.jmlab.dev` now serves the built `dist/` output through `we-never-meet.service`.
- The previous public Vite dev server exposure has been stopped.
- Public URL returns `X-Served-By: we-never-meet-static` and no longer includes `@vite/client`.
- DB file path: `data/we-never-meet.sqlite`.
- Browser persistence API path: `/api/groups/:shareId`.
- New rooms created after this deployment use server DB sync instead of seed-only sharing.
- Older localStorage-only links are not automatically migrated.
- Member routes preserve the member access key after nickname entry.
- Calendar date cells show available participant names under the count.
- Server writes merge availability to avoid stale browser saves dropping another person's choices.
- Server pushes room updates through `/api/groups/:shareId/events` using SSE over fetch streams.
- Browser tabs receive same-room updates without reload, with 30s polling fallback if the stream drops.
- Empty calendar days no longer show `0명 가능`.
- Main room UI uses top view tabs instead of a left navigation menu, giving the calendar more horizontal room.
- Participant nickname passwords are stored server-side as salted PBKDF2 hashes in `participant_auth`.
- Existing no-password nicknames are claimed on first successful password entry.
- Calendar date cells now render all visible participant name chips instead of folding after four names with `+N`.
- Public sample placeholders, default group data, and seed records have been anonymized to generic sample members.
- Manual SQLite backup is available through `npm run server:backup`.
- Backup files and manifests are written under private `data/backups/` with `0700` directory and `0600` file permissions.
- Daily user-systemd backup timer is installed and active; check status with `systemctl --user status we-never-meet-backup.timer` and `journalctl --user -u we-never-meet-backup.service` when needed.
- Owners can return to owner login from the management screen and switch between multiple rooms in the same browser session.
- Logged-in users now have a visible header `모임 전환` button on every main view.
- Browser session state is now also stored per room, keyed by `shareId`.
- Late stream/create/login/member-note responses are guarded so they do not overwrite a different active room after switching.
- Reopened rooms now retry realtime subscription after `loading` finishes, even when localStorage already had a participant session.
- WebSocket realtime sync now closes and reconnects on error, reconnects after 60s without keepalive/group frames, and polls every 5s while disconnected.
- Logged-in users can change their own nickname from the header `내 정보` menu.
- Nickname changes update the server-side participant auth nickname key, so the new nickname can be used for later login with the same password.
- Calendar month navigation is local to each browser view; stale clients cannot persist shared month changes for existing rooms.
- View-tab switching between schedule, ledger, and management remains local to each browser session and was verified across two browser contexts.
- SQLite app connection uses `pragma busy_timeout = 5000`.
- Participant join and group PUT save routes now read the latest row, validate role/access, merge, sync auth names, and write inside `BEGIN IMMEDIATE` transactions to reduce stale JSON overwrites.
- Expense entries can store optional `splitParticipantIds`; missing values are treated as all active participants for backward compatibility.
- Expense add/edit UI includes a compact `정산 대상` participant picker and expense rows display `정산 전원` / `정산 N명` labels.
- Refactor loop slice 1A landed (commit e2f2a98 "Refactor server handlers and add merge tests"):
  - `server/apiHandler.mjs` and `server/socketUpgradeHandler.mjs` were extracted from `server.mjs`.
  - App navigation state was extracted into `src/hooks/useAppNavigation.ts`.
  - Server merge/state tests now cover role merge behavior including treasurer incomes.

## Verification

- `npm run lint` passed.
- `npm run test` passed.
- `npm run build` passed.
- Docker Playwright desktop/mobile verification passed before DB credential block.
- Static server verification passed in `.artifacts/server-static/manifest.md`.
- Local DB live verification passed in `.artifacts/local-db-live/manifest.md`.
- Live E2E confirmed member availability sync across separate browser contexts.
- Calendar availability name verification passed in `.artifacts/calendar-availability-names/manifest.md`.
- Live member access reload verification passed in `.artifacts/member-access-live/manifest.md`.
- Local realtime SSE/browser verification passed in `.artifacts/realtime-sync/manifest.md`.
- Live realtime browser verification passed in `.artifacts/realtime-sync-live/manifest.md`.
- Calendar tabs/password verification passed in `.artifacts/calendar-tabs-password/manifest.md`.
- Live calendar tabs/password verification passed in `.artifacts/calendar-tabs-password-live/manifest.md`.
- All-name calendar chip verification passed locally and live in `.artifacts/all-names-calendar/` and `.artifacts/all-names-calendar-live/`.
- Text search for prior real-name examples passed; remaining Korean personal-name hits are only operational docs addressing 정민님.
- Manual SQLite backup smoke passed with `npm run server:backup`; generated backup passed `pragma integrity_check`.
- Daily backup timer install passed; `we-never-meet-backup.timer` is enabled and active. Verify the next scheduled run with `systemctl --user list-timers we-never-meet-backup.timer`.
- Multi-room owner switch verification passed locally and live in `.artifacts/multi-owner-switch/`.
- Realtime calendar update verification passed locally and live in `.artifacts/multi-owner-switch/`.
- Visible switch-button verification passed locally and live in `.artifacts/switch-button/`.
- Realtime reopen regression verification passed locally and live in `.artifacts/realtime-regression/`.
- Profile rename, local month, and view-tab isolation verification passed locally and live in `.artifacts/profile-month/`.
- Concurrent participant join smoke passed against a temporary SQLite DB and local port; 12 simultaneous joins preserved all 13 final participants including the owner.
- Expense split participant picker verification passed with `npm test`, `npm run lint`, `npm run build`, and Playwright desktop/mobile screenshots in `.artifacts/expense-split-*-clear.png`.
- On 2026-07-08: `npm run test` passed, `npm run lint` passed, `npm run build` passed.
- On 2026-07-09: product decision recorded by 정민님: do not provide a settlement result table or transfer guide in this project loop. Treat settlement-table/transfer-guide suggestions as excluded scope unless explicitly reopened.
- On 2026-07-12: operations transition checklist passed:
  - `npm run test`: 11 files / 157 tests passed.
  - `npm run lint`: passed.
  - `npm run build:verify`: passed without touching live `dist/`.
  - `we-never-meet.service`: active.
  - `we-never-meet-backup.timer`: active; next run scheduled for 2026-07-13 03:30 KST.
  - Latest backup manifest `data/backups/we-never-meet-20260711T183027Z.json` has `integrity: ok`.
  - `https://wnm.jmlab.dev/`: HTTP 200 with `X-Served-By: we-never-meet-static`.

## Operations Mode

- Stop continuous improvement-task discovery loops by default.
- Open a new maintenance loop only for a user-reported issue, repeated live friction, failed verification, security/dependency update, backup/service health failure, or explicit product request from 정민님.
- Keep relational DB migration as a separate approval-gated migration project.
- Keep Phase 4, settlement result table, and transfer guide out of scope unless explicitly reopened.
- For routine maintenance, verify with `npm run test`, `npm run lint`, and `npm run build:verify`.
- For UI-visible changes, add Playwright desktop/mobile screenshot verification before reporting done.
- For deployments, use `npm run server:deploy` only after the relevant local checks pass and no migration/permission/security approval gate is open.

## Server Hosting

- Unit: `/home/sjm9829/.config/systemd/user/we-never-meet.service`
- Template: `ops/we-never-meet.service`
- Start/redeploy: `npm run server:deploy`
- Status: `systemctl --user status we-never-meet.service`
- Logs: `journalctl --user -u we-never-meet.service`

## Daily Backup Timer

- Templates: `ops/we-never-meet-backup.service`, `ops/we-never-meet-backup.timer`
- Installed units: `~/.config/systemd/user/we-never-meet-backup.{service,timer}`
- Install: `npm run server:backup:install-timer` (copies templates, runs `daemon-reload`, enables and starts **only** the backup timer, prints status; main web service is not touched)
- Schedule: `OnCalendar=*-*-* 03:30:00`, `Persistent=true`
- Verify: `systemctl --user status we-never-meet-backup.timer`, `systemctl --user list-timers we-never-meet-backup.timer`, `journalctl --user -u we-never-meet-backup.service -n 50`
- Run on demand: `systemctl --user start we-never-meet-backup.service`
- Disable: `systemctl --user disable --now we-never-meet-backup.timer`
- Failure check: if the timer is `inactive` / `failed`, inspect
  `journalctl --user -u we-never-meet-backup.timer` and
  `journalctl --user -u we-never-meet-backup.service`; a failed run may stop
  before writing a manifest, so use the journal first and check the latest
  `we-never-meet-*.json` `integrity` field when a manifest exists.
  `Persistent=true` catches missed runs only while the user systemd instance is
  alive; long outages trigger one run on next instance start.

## Next Action

1. Operate the current production service.
2. Keep using newly generated links for real rooms.
3. Monitor `we-never-meet.service` logs only when sync errors or user reports appear.
4. Treat handler-level tests as maintenance backlog, not an active blocker.
5. Treat relational DB migration as a separate approval-gated migration project.
6. Do not prioritize Phase 4 or new feature work in this maintenance loop.
7. Excluded scope: settlement result table / transfer guide.
