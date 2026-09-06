# We Never Meet Server Operations

Status: production active; runtime is Docker on the `k6-app` host, deployed through Gitea Actions;
server SQLite persistence, nickname/password auth, realtime sync, and daily backups are live
Updated: 2026-09-06

## Current State (verified 2026-09-06)

- Public entry point: `https://wnm.jmlab.dev/` returns HTTP 200 and `/healthz` returns
  `{"ok":true,"dataReady":true}`.
- Runtime host: `k6-app` (`192.168.1.208`). Direct origin check
  `http://192.168.1.208:3033/healthz` returns the same healthy body with
  `X-Served-By: we-never-meet-api`.
- Containers on `k6-app`, both `--restart unless-stopped`, `--read-only`, `--tmpfs /tmp`, image
  `gitea.jmlab.dev/sjm9829/we-never-meet@sha256:efc36c08ff2f...ac818f26`:
  - `we-never-meet`: `-p 3033:5173`, healthy, started `2026-08-30T09:19:52Z`, `RestartCount=0`.
  - `we-never-meet-backup`: runs `node scripts/backup-scheduler.mjs`, no healthcheck.
  - Both carry `com.jmlab.deployed-by=gitea-actions` and
    `com.jmlab.revision=6b36ce42eae5a4b75653363b1691998764a2ad22`, which equals `origin/main`.
- Database: host `/srv/wtr/we-never-meet/data/we-never-meet.sqlite`, mounted into the container as
  `/var/lib/we-never-meet/we-never-meet.sqlite` (`WNM_DB_PATH`). `pragma integrity_check` = `ok`,
  `journal_mode=delete`, tables `groups` / `participant_auth` / `member_notes`,
  counts `groups=20`, `participant_auth=32`, `member_notes=0`, newest
  `groups.updated_at = 2026-07-31 05:34:30`.
- Backups: `/srv/wtr/we-never-meet/data/backups/`, written by the scheduler container every day at
  `18:30 UTC` (`03:30 KST`, `WNM_BACKUP_HOUR_UTC` / `WNM_BACKUP_MINUTE_UTC` defaults), newest 30 kept.
  At check time 23 database files existed; latest `we-never-meet-20260905T183000Z.sqlite`
  (`integrity: ok`, same table counts).
- Front-end build identity: local `npm run build` on `origin/main` produces
  `dist/assets/index-DLuUgefq.js` and `dist/assets/index-DyHIvsSq.css`, which are exactly the asset
  names served by `https://wnm.jmlab.dev/`. The tied-recommendation CSS rule
  (`background:#2563eb`) is present in the live stylesheet, so commit `a8850154` is deployed.
- The pre-Docker hosts are gone: `192.168.1.120` (WTR VM) and `192.168.1.170` (old dev VM) are
  unreachable (`no route to host`, ports 22/3033 closed), no `we-never-meet` systemd unit exists on
  `k6-app`, and nothing listens on `5173` any more. `ops/*.service` / `ops/*.timer` in this repo are
  retired templates (see the deprecation notes inside them).

## Deployment Pipeline

`.gitea/workflows/ci.yml` runs three jobs on push:

1. `quality` (lint, `vitest run`, `build:verify`, container smoke) on `runs-on: k6-deploy`.
2. `publish-image` on `runs-on: k6-deploy`: `docker build`, login to `${REGISTRY_HOST}`, push
   `sjm9829/we-never-meet:${{ github.sha }}` with
   `org.opencontainers.image.revision=${{ github.sha }}`.
3. `deploy-production` on `runs-on: k6-deploy`, guarded by `if: github.event_name == 'push' &&
   github.ref == 'refs/heads/main'` so no branch or feature push can start a production swap: pull by digest, verify the mounted database
   (`scripts/check-db.mjs`, ownership `1000:1000`, `0700` dir / `0600` file), take
   `deploy-backups/pre-<sha>.sqlite` with `scripts/snapshot-db.mjs`, start a candidate container
   from `candidates/<sha>`, health-check it, then swap `we-never-meet` and `we-never-meet-backup`
   with rollback helpers (`restore_database_and_previous`, `restart_previous`) on any failure, and
   finish with `Verify WTR LAN health` against `http://192.168.1.208:3033`.

## Pipeline Defects And Status

1. Fixed 2026-09-06: `Verify WTR LAN health` used to curl `http://192.168.1.120:3033`, an address
   that is unreachable from every host including `k6-app` itself (`No route to host`). Because that
   step runs **after** the container swap, a deploy would have gone red while the new release stayed
   live. The workflow now targets `http://192.168.1.208:3033`.
2. Fixed 2026-09-06: the workflow required runner labels `k6-build` and `wtr-deploy`, but the live
   fleet advertises `wtr-build` (dev VM runner, busy with other repos) and `k6-deploy`
   (`k6-deploy-runner-01` on `k6-app`, 68 jobs in 30 days for other repos and zero for this app,
   which last deployed on 2026-08-14 through the now-retired WTR VM runner). All three jobs now use
   `runs-on: k6-deploy`.
3. Open: `main` is a **protected branch**; direct `git push origin main` is rejected
   (`Not allowed to push to protected branch main`), so changes must land through a pull request.
4. Open: `WORKBENCH_GITEA_TOKEN` is empty in this session environment and no config file defines it
   (`~/.config/workbench/channel.env` has only `WORKBENCH_GITEA_BASE_URL`, `_SSH_KEY_FILE`, `_OWNER`,
   `_REPO`, `_TIMEOUT_MS`), so Gitea API calls return `401 token is required` and PRs cannot be
   created or merged programmatically. Run status has to be read from `k6-deploy-runner-01` logs on
   `k6-app` and from the `com.jmlab.revision` label of the live container instead of the API.
5. Observation 2026-09-06: pushing branch `codex/ci-k6-deploy-labels` produced **two** tasks on
   `k6-deploy-runner-01` (4222, 4223) even though only `quality` should run off `main`. The live
   container kept `com.jmlab.revision=6b36ce4...`, so nothing was deployed, but an explicit
   `main`-only guard was added to `deploy-production` so a non-`main` push can never reach the swap.

## Verification (2026-09-06)

- `npm ci`: 184 packages, exit 0.
- `npm run lint`: exit 0.
- `npx vitest run`: 13 files / 164 tests passed.
- `npm run build`: exit 0, output hashes match the live bundle.
- `npm run smoke:server`: `Server smoke passed`.
- Live: `/healthz` `{"ok":true,"dataReady":true}`; unknown `shareId` → `404 group not found`;
  empty owner login → `400 owner credentials invalid`; unknown SPA path → 200 SPA fallback.
- `k6-app` read-only checks: container health, DB `integrity_check`, backup manifest, task history.

## Operations Mode

- Routine maintenance verification: `npm run lint`, `npm test`, `npm run build`.
- Production inspection and runbook commands: `ops/RUNBOOK.md`.
- Keep relational DB migration as a separate approval-gated project.
- Excluded scope unless explicitly reopened: settlement result table, transfer guide, Phase 4 work.
- Do not re-apply the retired systemd templates; the Docker deployment owns the service.

## Next Action

1. Confirm that the first run after this CI fix goes green and that `com.jmlab.revision` on the live
   `we-never-meet` container advances to the new `main` revision.
2. Reissue a Gitea API token for this session so CI status becomes queryable.
4. Optional hardening: pin a `--restart` policy check and a monitoring probe on
   `http://192.168.1.208:3033/healthz`.

## Historical Record (pre-Docker era, retired paths)

The following entries describe the earlier single-host deployment
(`/home/sjm9829/.openclaw/workspace/we-never-meet`, later `192.168.1.170`, then the WTR VM
`192.168.1.120`). Product behaviour is still accurate; host paths, `systemctl --user` commands,
`data/we-never-meet.sqlite`, and `X-Served-By: we-never-meet-static` are obsolete.

- Server-local SQLite persistence, `/api/groups/:shareId` browser persistence path, and realtime
  sync over `/api/groups/:shareId/events` (SSE over fetch streams, 30s polling fallback) are live.
- Older localStorage-only links were not automatically migrated; new rooms use server DB sync.
- Member routes preserve the member access key after nickname entry; role merge runs inside
  `BEGIN IMMEDIATE` transactions with `pragma busy_timeout = 5000`.
- UI uses top view tabs (`schedule` / `ledger` / `manage`); month navigation and tab selection are
  per browser session, and room session state is keyed by `shareId`.
- Participant nicknames authenticate against salted PBKDF2 hashes in `participant_auth`; a
  no-password nickname is claimed on first successful password entry; nickname changes rewrite the
  auth nickname key.
- Calendar cells show every available participant name instead of folding after four.
- Owner can return to owner login and switch between multiple rooms; `모임 전환` is visible in the
  header of every main view.
- Expense entries support optional `splitParticipantIds` (`정산 전원` / `정산 N명` labels); missing
  values fall back to all active participants.
- Product decision on 2026-07-09 by 정민님: no settlement result table and no transfer guide in this
  project loop.
- Refactor slice 1A (commit `e2f2a98`) extracted `server/apiHandler.mjs`,
  `server/socketUpgradeHandler.mjs`, and `src/hooks/useAppNavigation.ts`, and added role-merge tests.
- 2026-07-12 operations transition: 11 files / 157 tests passed, `build:verify` passed, systemd
  service and backup timer active, latest manifest `integrity: ok`.
