# We Never Meet

React/Vite MVP for coordinating group availability, meetups, dues, expenses, and settlement.

## Persistence

The production server stores shared group state in a local SQLite database:

```text
data/we-never-meet.sqlite
```

The browser talks to the same Node server through `/api/groups/:shareId`.
`shareId` identifies the room, `memberKey` is the member access key, and `treasurerKey` is the organizer access key. Member access can update participants and availability; organizer-only fields such as special days, meetup records, dues, expenses, and room keys are protected by the API. Calendar month navigation and view-tab switching are local to each browser session and are not persisted as shared group state.

## Development

```bash
npm install
npm run dev
npm run test
npm run lint
npm run build
npm run build:dist
npm run build:verify
npm run server:backup
npm run server:deploy
```

- `build` and `build:dist` produce the production `dist/` directory.
- `build:verify` runs TypeScript and Vite into `dist-verify/` for safe server-side verification without overwriting the live `dist/`.
- `server:deploy` builds the production dist and restarts the user-level systemd service.

## Backups

Run `npm run server:backup` to create a private SQLite backup under
`data/backups/`. The backup script verifies the copy with SQLite
`integrity_check`, writes a sanitized manifest, and keeps the newest 30 backups
by default.

To run the backup automatically every day, install the user-level systemd
timer:

```bash
npm run server:backup:install-timer
```

That script copies `ops/we-never-meet-backup.service` and
`ops/we-never-meet-backup.timer` (daily at `03:30`, `Persistent=true`) into
the user systemd unit directory, reloads, enables, and starts only the
backup timer. It does not touch the main `we-never-meet.service`.

Verify, run on demand, disable, and failure-check commands are documented
in `ops/backup-restore.md` under "Daily Backup Timer".

## Screenshot Verification

Run `npm run verify:screenshots` to capture and verify UI screenshots.
Ensure the dev server is running separately (e.g., `npm run dev`).
If Playwright is not installed in project dependencies, set `PLAYWRIGHT_RESOLVE_FROM` to the path containing the `node_modules` with Playwright.

For repeated verification artifacts, copy `templates/artifact-manifest.md` into `.artifacts/<task>/manifest.md`.

Environment variables:
- `BASE_URL`: Target URL (default `http://localhost:5174`)
- `ROUTE`: Path to verify (default `/`)
- `ARTIFACT_DIR`: Output directory (default `.artifacts/screenshot-verify`)
- `WAIT_FOR_SELECTOR`: Selector to wait for (default `body`)

## Database Notes

Current DB persistence stores one JSON document per group in SQLite. That keeps the MVP migration small, but the next hardening step should split the JSON into relational tables for:

- `groups`
- `participants`
- `availability`
- `special_days`
- `meetups`
- `dues`
- `expenses`
