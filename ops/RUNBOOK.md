# We Never Meet Operations Runbook (Docker / Gitea Actions era)

Verified on 2026-09-06 against the live deployment. Read-only commands are marked; everything else
changes production state and needs explicit approval.

## Topology

| Item | Value |
| --- | --- |
| Public URL | `https://wnm.jmlab.dev/` |
| Origin | `http://192.168.1.208:3033/` (host `k6-app`) |
| Web container | `we-never-meet` (`-p 3033:5173`, `--read-only`, `--restart unless-stopped`) |
| Backup container | `we-never-meet-backup` (`node scripts/backup-scheduler.mjs`) |
| Image | `gitea.jmlab.dev/sjm9829/we-never-meet:<git-sha>` (deployed by digest) |
| Data | `/srv/wtr/we-never-meet/data` → `/var/lib/we-never-meet` |
| Database | `/srv/wtr/we-never-meet/data/we-never-meet.sqlite` |
| Backups | `/srv/wtr/we-never-meet/data/backups/` (daily 18:30 UTC, newest 30) |
| In-container env | `PORT=5173`, `HOST=0.0.0.0`, `WNM_DB_PATH=/var/lib/we-never-meet/we-never-meet.sqlite`, `WNM_BACKUP_DIR=/var/lib/we-never-meet/backups` |

Access: `ssh -i ~/.ssh/k6_runtime_ed25519 sjm9829@192.168.1.208`.

## Health (read-only)

```bash
curl -fsS https://wnm.jmlab.dev/healthz          # {"ok":true,"dataReady":true}
curl -fsS http://192.168.1.208:3033/healthz      # same body, X-Served-By: we-never-meet-api
curl -fsSI http://192.168.1.208:3033/ | head -1  # 200 and <title>We Never Meet</title>
```

`/healthz` returns `dataReady:false` when the DB file or a required table is missing
(`server/health.mjs` requires `groups`, `participant_auth`, `member_notes`).

## Containers (read-only)

```bash
docker ps --filter name=we-never-meet   --format '{{.Names}}|{{.Status}}|{{.Ports}}|{{.Image}}'
docker inspect we-never-meet --format '{{json .Config.Labels}}'   # com.jmlab.revision = deployed sha
docker inspect we-never-meet --format '{{.State.Health.Status}} restarts={{.RestartCount}}'
docker logs --tail 100 we-never-meet
docker logs --tail 50 we-never-meet-backup
```

## Database (read-only)

```bash
docker exec we-never-meet node -e "const{DatabaseSync}=require('node:sqlite');const d=new DatabaseSync(process.env.WNM_DB_PATH,{readOnly:true});console.log(JSON.stringify({integrity:d.prepare('pragma integrity_check').get(),journal:d.prepare('pragma journal_mode').get(),groups:d.prepare('select count(*) c from groups').get().c,auth:d.prepare('select count(*) c from participant_auth').get().c,notes:d.prepare('select count(*) c from member_notes').get().c,newest:d.prepare('select max(updated_at) m from groups').get()}))"
```

Expected 2026-09-06 baseline: `integrity ok`, `journal_mode delete`, `groups=20`, `auth=32`,
`notes=0`, `newest 2026-07-31 05:34:30`. Do not dump room, member, or note contents in reports.

## Backups

Automatic: the `we-never-meet-backup` container runs `scripts/backup-scheduler.mjs` at
`18:30 UTC` (`03:30 KST`) and keeps 30 sets. Each set is a `.sqlite` plus a `.json` manifest holding
`integrity`, sanitized counts, size, and SHA-256.

```bash
# read-only: newest sets
docker exec we-never-meet-backup sh -c 'ls -lt /var/lib/we-never-meet/backups | head -8'

# read-only: verify one manifest
docker exec we-never-meet-backup sh -c 'cat /var/lib/we-never-meet/backups/<set>.json'

# on demand (writes a new set only; state-changing but additive)
docker exec we-never-meet-backup node scripts/backup-db.mjs
```

## Restore (approval required)

1. Snapshot the current DB first:
   `docker exec we-never-meet-backup node scripts/backup-db.mjs`
2. Stop the web container: `docker stop we-never-meet`
3. Replace: `cp -p /srv/wtr/we-never-meet/data/backups/<set>.sqlite /srv/wtr/we-never-meet/data/we-never-meet.sqlite`
   then `chown 1000:1000` and `chmod 600` the file.
4. Start: `docker start we-never-meet`, then re-run the health and database checks above.

## Redeploy / rollback

The normal path is a push to `main`, which builds, publishes, and deploys through Gitea Actions
(`.gitea/workflows/ci.yml`). Before using it, read **Known Defects** in `TASK_STATE.md`: the LAN
health target and the runner labels in the workflow are stale.

Manual rollback on `k6-app` (approval required):

```bash
docker stop we-never-meet we-never-meet-backup
docker rename we-never-meet we-never-meet.broken || true      # only if a rollback container exists
docker rename we-never-meet-rollback we-never-meet || true
docker start we-never-meet we-never-meet-backup
curl -fsS http://192.168.1.208:3033/healthz
```

`/srv/wtr/we-never-meet/deploy-backups/pre-<sha>.sqlite` and
`/srv/wtr/we-never-meet/candidates/<sha>` are pipeline artifacts. They are absent on the current
host because the running container mounts `data/` directly and the last deploy predates those
layout changes.

## Local validation

```bash
npm ci
npm run lint
npx vitest run
npm run build
npm run smoke:server
```

## Retired material

`ops/we-never-meet.service`, `ops/we-never-meet-backup.service`, `ops/we-never-meet-backup.timer`,
`scripts/deploy-server.sh`, `npm run server:deploy`, and `npm run server:backup:install-timer`
belong to the earlier host/systemd deployment. They still exist in the repo but must not be applied:
the app now runs as Docker containers on `k6-app`, and the old hosts `192.168.1.120` /
`192.168.1.170` are unreachable.
