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

The normal path is a pull request merged into `main` (direct `git push origin main` is rejected by
branch protection). `.gitea/workflows/ci.yml` then builds, publishes and deploys on the `k6-deploy`
runners. The runner labels and the LAN health target were corrected and verified end to end on
2026-09-06: `main` `eb0b29e`, run 12, all three jobs success, live
`com.jmlab.revision=eb0b29edf128...`.

Check CI status without the web UI. Token: `~/.config/workbench/gitea.token` (scope
`write:repository`; `verify=False` is needed for the self-signed certificate):

```bash
T=$(cat ~/.config/workbench/gitea.token)
curl -ks -H "Authorization: token $T" \
  "https://gitea.jmlab.dev/api/v1/repos/sjm9829/we-never-meet/actions/runs?limit=5"
# run_number is what the web UI shows; id is what the jobs endpoint wants
curl -ks -H "Authorization: token $T" \
  "https://gitea.jmlab.dev/api/v1/repos/sjm9829/we-never-meet/actions/runs/<id>/jobs"
# failure detail: /actions/jobs/<job_id>/logs ; PRs: /pulls (POST needs head=owner:branch)
```

Manual rollback on `k6-app` (approval required):

```bash
docker stop we-never-meet we-never-meet-backup
docker rename we-never-meet we-never-meet.broken || true      # only if a rollback container exists
docker rename we-never-meet-rollback we-never-meet || true
docker start we-never-meet we-never-meet-backup
curl -fsS http://192.168.1.208:3033/healthz
```

`/srv/wtr/we-never-meet/deploy-backups/pre-<sha>.sqlite` and `/srv/wtr/we-never-meet/candidates/<sha>`
are pipeline artifacts and are root-owned, so the runtime ssh user cannot `ls` them (`sudo -n ls`
works). The 2026-09-06 deploy created `deploy-backups/pre-eb0b29edf128....sqlite` and
`candidates/eb0b29edf128...`, so that layout is live on the host.

## Docs-only changes (2026-09-07)

`ci.yml` now carries `paths-ignore: ['**.md']` on the `push` trigger, so a merge that changes
only Markdown does not run `quality`, `publish-image`, or `deploy-production`. Checks still run on
the pull request itself, and `workflow_dispatch` still runs the full pipeline. Consequence: after a
docs-only merge the deployed `com.jmlab.revision` label stays at the last commit that changed code,
so compare against the last code commit rather than `origin/main` HEAD.

- Required merge check on `main` is `We Never Meet CI/CD / quality (pull_request)` (set 2026-09-08);
  a docs-only PR therefore merges normally once its own `quality` check passes, while the merge push
  creates no pipeline run.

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

## Appendix: One-Time Data Bootstrap (historical, 2026-08-14)

`stage-data.yml` existed only on the branch `codex/wtr-wnm-data-stage` (tip `55d9a003d7e86517370ab75fa746ea06afe92cde`, never merged into `main`). It ran once and succeeded as run 4 on 2026-08-14, which is how the approved WTR SQLite snapshot first landed in `/srv/wtr/we-never-meet/data`. The branch was deleted on 2026-09-07 after copying the recipe here, so this section is the surviving record.

Sequence: pull `sjm9829/we-never-meet-bootstrap:a885015-5b31b100eab3`; `docker cp` `/payload/state.sqlite.enc` out of it; require sha256 `b99d34fa67a79870c92f21a1d0886cfce344fb679677e95d48115dd13eb15d80`; decrypt with `openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000` keyed by `DATA_BOOTSTRAP_KEY`; require sha256 `5b31b100eab344b88daae95f5dc448bc6aa88cc020cdb1a4b9103cd05b3a58c9`; then, **only when `/state/data` does not already exist**, install `data/we-never-meet.sqlite` (mode 600, owner `1000:1000`) through a staged directory and an atomic `mv`; finally assert `pragma integrity_check` is `ok` and print `groups` / `participant_auth` / `member_notes` counts.

Reuse conditions before anyone tries this again:

- It triggered on a push to `codex/wtr-wnm-data-stage` and used `runs-on: wtr-deploy`. That label is retired; the fleet advertises `wtr-build` and `k6-deploy`, so a re-run must retarget `k6-deploy` or it will queue forever. A modernized `workflow_dispatch`-only port now lives at `.gitea/workflows/bootstrap-data.yml` (added 2026-09-07, never run).
- `test ! -e /state/data` makes it inert wherever data already exists, which includes `k6-app`. Keep that guard unless an overwrite is the explicit intent.
- Needs secrets `DATA_BOOTSTRAP_KEY`, `REGISTRY_HOST`, `REGISTRY_USER`, `REGISTRY_TOKEN` and the bootstrap image still in the registry. Verified 2026-09-07: the repo has only `REGISTRY_HOST`, `REGISTRY_USER`, `REGISTRY_TOKEN` — **`DATA_BOOTSTRAP_KEY` is absent**, so a re-run fails until it is re-created. The bootstrap image itself stays unverified (the API token lacks `read:packages`; the packages endpoint answers 404).
- On `k6-app` the equivalent target today is the bind-mounted `/srv/wtr/we-never-meet/data`; snapshot it to `deploy-backups/` first, as the pipeline does.

### Bootstrap key status (2026-09-08)

The repo secret `DATA_BOOTSTRAP_KEY` now holds a freshly generated UUID created on 2026-09-08
(value held by the operator; Gitea secrets are write-only and cannot be read back). It does
**not** decrypt the historical `state.sqlite.enc` from the 2026-08-14 one-time stage because the
original passphrase was not retained. A fresh-host bootstrap today therefore has two paths:
restore from a plaintext nightly backup (simplest), or rebuild the bootstrap image payload
re-encrypted with this key and update the image tag/sha256 in `.gitea/workflows/bootstrap-data.yml`
(which also still carries a now-stale comment about the secret being absent; fold that edit into the
next code PR, since editing any `.gitea/workflows/*.yml` on `main` triggers the full pipeline).

<details><summary>stage-data.yml, verbatim (83 lines)</summary>

```yaml
name: We Never Meet one-time data stage

on:
  push:
    branches: [codex/wtr-wnm-data-stage]

jobs:
  stage-data:
    name: stage-data
    runs-on: wtr-deploy
    timeout-minutes: 10
    container:
      image: catthehacker/ubuntu:act-latest
    steps:
      - name: Decrypt and stage the approved SQLite snapshot
        shell: bash
        env:
          DATA_BOOTSTRAP_KEY: ${{ secrets.DATA_BOOTSTRAP_KEY }}
        run: |
          set -euo pipefail

          encrypted_sha="b99d34fa67a79870c92f21a1d0886cfce344fb679677e95d48115dd13eb15d80"
          database_sha="5b31b100eab344b88daae95f5dc448bc6aa88cc020cdb1a4b9103cd05b3a58c9"
          revision="a88501546a597ecf7c67aa5a81d63f742c621bdf"
          image="${{ secrets.REGISTRY_HOST }}/sjm9829/we-never-meet-bootstrap:a885015-5b31b100eab3"
          app_root="/srv/wtr/we-never-meet"
          transfer_container="wnm-data-transfer-${{ github.run_id }}"
          loader_container="wnm-data-loader-${{ github.run_id }}"
          transfer_dir="$(mktemp -d)"
          encrypted_database="${transfer_dir}/state.sqlite.enc"
          database="${transfer_dir}/we-never-meet.sqlite"

          cleanup() {
            docker rm -f "${transfer_container}" "${loader_container}" >/dev/null 2>&1 || true
          }
          trap cleanup EXIT

          test -n "${DATA_BOOTSTRAP_KEY}"
          command -v openssl >/dev/null
          printf '%s' "${{ secrets.REGISTRY_TOKEN }}" | docker login "${{ secrets.REGISTRY_HOST }}" -u "${{ secrets.REGISTRY_USER }}" --password-stdin
          docker pull "${image}"
          docker create --name "${transfer_container}" "${image}" /bin/true >/dev/null
          docker cp "${transfer_container}:/payload/state.sqlite.enc" "${encrypted_database}"
          test "$(sha256sum "${encrypted_database}" | awk '{print $1}')" = "${encrypted_sha}"

          DATA_BOOTSTRAP_KEY="${DATA_BOOTSTRAP_KEY}" openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
            -pass env:DATA_BOOTSTRAP_KEY -in "${encrypted_database}" -out "${database}"
          test "$(sha256sum "${database}" | awk '{print $1}')" = "${database_sha}"

          docker create \
            --name "${loader_container}" \
            --user 0:0 \
            -e REVISION="${revision}" \
            -v "${app_root}:/state" \
            node:24-alpine@sha256:d32cdf619f63fe0471182d08996dd516c6275bb5fd31ae06e55a570bd9e1ad43 \
            sh -ceu '
              test ! -e /state/data
              stage="/state/data.stage-${REVISION}"
              test ! -e "${stage}"
              install -d -m 700 "${stage}"
              install -m 600 /tmp/we-never-meet.sqlite "${stage}/we-never-meet.sqlite"
              chown -R 1000:1000 "${stage}"
              mv "${stage}" /state/data
            ' >/dev/null
          docker cp "${database}" "${loader_container}:/tmp/we-never-meet.sqlite"
          docker start -a "${loader_container}"

          docker run --rm --no-healthcheck \
            --read-only \
            --mount "type=bind,src=${app_root}/data,dst=/state" \
            -e WNM_DB_PATH=/state/we-never-meet.sqlite \
            node:24-alpine@sha256:d32cdf619f63fe0471182d08996dd516c6275bb5fd31ae06e55a570bd9e1ad43 \
            node --input-type=module -e '
              import { DatabaseSync } from "node:sqlite";
              const db = new DatabaseSync(process.env.WNM_DB_PATH, { readOnly: true });
              const integrity = db.prepare("pragma integrity_check").get().integrity_check;
              const counts = Object.fromEntries(["groups", "participant_auth", "member_notes"].map((table) => [table, db.prepare(`select count(*) as count from ${table}`).get().count]));
              db.close();
              if (integrity !== "ok") throw new Error(`integrity_check failed: ${integrity}`);
              console.log(JSON.stringify({ integrity, counts }));
            '

          echo "We Never Meet persistent database stage passed."
```

</details>
