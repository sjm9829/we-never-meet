# We Never Meet Server Operations

Status: production active; runtime is Docker on the `k6-app` host, deployed through Gitea Actions;
server SQLite persistence, nickname/password auth, realtime sync, and daily backups are live
Updated: 2026-09-06

## Current State (verified 2026-09-07)

- Public entry point: `https://wnm.jmlab.dev/` returns HTTP 200 and `/healthz` returns
  `{"ok":true,"dataReady":true}`.
- Runtime host: `k6-app` (`192.168.1.208`). Direct origin check
  `http://192.168.1.208:3033/healthz` returns the same healthy body with
  `X-Served-By: we-never-meet-api`.
- Containers on `k6-app`, both `--restart unless-stopped`, `--read-only`, `--tmpfs /tmp`, image
  `gitea.jmlab.dev/sjm9829/we-never-meet@`sha256:0b341d61fd5174743966d7a68273f81a6e5020ccaf6c4fde6b7db82ec613f699`:
  - `we-never-meet`: `-p 3033:5173`, healthy, started `2026-09-07T16:34:10Z`, `RestartCount=0`.
  - `we-never-meet-backup`: runs `node scripts/backup-scheduler.mjs`, no healthcheck.
  - Both carry `com.jmlab.deployed-by=gitea-actions` and
    `com.jmlab.revision=7a03bb97f27332fb2389bb3c940fc1e3967dd6eb` (the last commit that changed code; docs-only merges now skip the pipeline, so the label can lag `origin/main`).
- Database: host `/srv/wtr/we-never-meet/data/we-never-meet.sqlite`, mounted into the container as
  `/var/lib/we-never-meet/we-never-meet.sqlite` (`WNM_DB_PATH`). `pragma integrity_check` = `ok`,
  `journal_mode=delete`, tables `groups` / `participant_auth` / `member_notes`,
  counts `groups=20`, `participant_auth=32`, `member_notes=0`, newest
  `groups.updated_at = 2026-07-31 05:34:30`.
- Backups: `/srv/wtr/we-never-meet/data/backups/`, written by the scheduler container every day at
  `18:30 UTC` (`03:30 KST`, `WNM_BACKUP_HOUR_UTC` / `WNM_BACKUP_MINUTE_UTC` defaults), newest 30 kept.
  Rolling daily sets (`.sqlite` + `.json` pairs); 50 files at the 2026-09-07 23:34Z check,
  latest `we-never-meet-20260907T183000Z` (one pair per day at 18:30 UTC). Pre-deploy
  snapshots live separately in
  `/srv/wtr/we-never-meet/deploy-backups/` (root-owned): `pre-eb0b29e*`, `pre-542259e*`, `pre-ef7a9cd*`, `pre-7a03bb97*`.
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
3. Resolved 2026-09-06: `main` is a **protected branch**; direct `git push origin main` is rejected
   (`Not allowed to push to protected branch main`). Changes land as branch + pull request + merge;
   PR #1 was opened and merged through the Gitea API and became `eb0b29e`.
4. Resolved 2026-09-06: a Gitea API token is stored in `~/.config/workbench/gitea.token` (0600) and
   exported as `WORKBENCH_GITEA_TOKEN` in `~/.config/workbench/channel.env`, so run status and pull
   requests are queryable from any session. Scope is `write:repository`, which is why
   `GET /api/v1/user` answers 403 while `/api/v1/repos/...`, `/actions/runs`, `/actions/runs/{id}/jobs`
   and `/pulls` work. Exact calls are in `ops/RUNBOOK.md`.
5. Fixed 2026-09-06: `quality` failed on the runner at `npm audit --audit-level=high`. Two high
   advisories (`GHSA-c83g-rgw3-j3cx`, `GHSA-73wf-gq98-2v4g`) affect `browserslist <=4.28.6`, pulled in
   transitively by `eslint-plugin-react-hooks → @babel/core → @babel/helper-compilation-targets`; it is
   build tooling and never enters the served bundle. `npm audit fix` moved it to 4.28.9 and touched
   `package-lock.json` only.
6. Closed 2026-09-06: the two tasks observed on one branch push were **not** two jobs. The `run 10`
   job listing shows `quality` success with `publish-image` and `deploy-production` `skipped`, so a
   non-`main` push cannot reach the swap. `docker logs` task ids on `k6-deploy-runner-01` are not 1:1
   with jobs; read job status from the API. The explicit `main`-only guard on `deploy-production` stays
   as defence in depth.

## First Green Pipeline Run From `main` (2026-09-06)

- `main` `eb0b29e`, run 12: `quality`, `publish-image` and `deploy-production` all success
  (last job finished 22:58:36 UTC).
- Live container `com.jmlab.revision=eb0b29edf128...`, started 22:58:30 UTC, `/healthz`
  `{"ok":true,"dataReady":true}`; the previous revision is retained as `we-never-meet-backup`.
- The pipeline artifacts are now real on `k6-app`: `deploy-backups/pre-eb0b29edf128....sqlite` and
  `candidates/eb0b29edf128...`. Both directories are root-owned, so the runtime ssh user cannot `ls`
  them; `sudo -n ls` works.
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

## Branch Disposal (2026-09-07)

- `codex/wtr-gitea-cicd-we-never-meet` was fully contained in `main` (`git diff main...branch` empty, `git cherry` silent) and was deleted from `origin`. Nothing was lost.
- `codex/wtr-wnm-data-stage` carried one unmerged commit that added `stage-data.yml`, a one-time bootstrap that had already done its job (live DB `integrity_check` ok, 20 groups, 32 `participant_auth`, newest `2026-07-31`). It could not run again as written (retired `wtr-deploy` label, plus its own "no data yet" guard). Its text is preserved verbatim in the `ops/RUNBOOK.md` appendix, and the branch was then deleted from `origin`.

## Next Action

1. Optional hardening: pin a `--restart` policy check and a monitoring probe on
   `http://192.168.1.208:3033/healthz`.
2. Optional: schedule a recurring `npm audit --audit-level=high` check so a new advisory cannot
   silently redden `quality` between deploys.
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
