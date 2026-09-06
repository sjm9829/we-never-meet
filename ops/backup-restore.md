# SQLite Backup and Restore

> **Current (since the 2026-08 WTR/k6 migration):** backups are produced by the
> `we-never-meet-backup` Docker container on host `k6-app` (`192.168.1.208`), writing to
> `/srv/wtr/we-never-meet/data/backups/` every day at `18:30 UTC` and keeping the newest 30 sets.
> The database is `/srv/wtr/we-never-meet/data/we-never-meet.sqlite`, mounted into the container as
> `/var/lib/we-never-meet`. Use the container commands in `ops/RUNBOOK.md` for routine work. The
> `npm run server:backup` / systemd-timer instructions below describe the retired single-host setup
> and are kept for history only.

`data/we-never-meet.sqlite` is the production database for `wnm.jmlab.dev`.
It contains room access keys and participant password hashes, so backups must
stay private.

## Create A Backup

```bash
npm run server:backup
```

By default this writes:

```text
data/backups/we-never-meet-YYYYMMDDTHHMMSSZ.sqlite
data/backups/we-never-meet-YYYYMMDDTHHMMSSZ.json
```

The script:

- uses SQLite `VACUUM INTO` for a consistent database copy
- sets `data/backups/` to `0700`
- sets backup and manifest files to `0600`
- verifies the copied DB with `pragma integrity_check`
- records sanitized table counts, size, and SHA-256 in the manifest
- keeps the newest 30 backups by default

Optional environment variables:

```bash
WNM_DB_PATH=/path/to/we-never-meet.sqlite
WNM_BACKUP_DIR=/path/to/private/backup-dir
WNM_BACKUP_KEEP=60
```

## Restore Checklist

Restoring replaces live service data and should only happen after approval.

1. Stop the service:

   ```bash
   systemctl --user stop we-never-meet.service
   ```

2. Preserve the current DB before replacing it:

   ```bash
   cp -p data/we-never-meet.sqlite data/we-never-meet.sqlite.before-restore
   chmod 600 data/we-never-meet.sqlite.before-restore
   ```

3. Copy the selected backup into place:

   ```bash
   cp -p data/backups/we-never-meet-YYYYMMDDTHHMMSSZ.sqlite data/we-never-meet.sqlite
   chmod 600 data/we-never-meet.sqlite
   chmod 700 data
   ```

4. Verify the restored DB:

   ```bash
   node - <<'NODE'
   import { DatabaseSync } from 'node:sqlite'
   const db = new DatabaseSync('data/we-never-meet.sqlite', { readOnly: true })
   console.log(db.prepare('pragma integrity_check').get())
   db.close()
   NODE
   ```

5. Start the service and verify the public endpoint:

   ```bash
   systemctl --user start we-never-meet.service
   systemctl --user is-active we-never-meet.service
   curl -I https://wnm.jmlab.dev/
   ```

## Daily Backup Timer

The backup can also run automatically each day through a systemd user timer.
Template files live next to the main service template:

- `ops/we-never-meet-backup.service` — `Type=oneshot`, runs `npm run server:backup`
- `ops/we-never-meet-backup.timer` — `OnCalendar=*-*-* 03:30:00`, `Persistent=true`

### Install

```bash
npm run server:backup:install-timer
```

`scripts/install-backup-timer.sh` copies both unit files into the user's
systemd unit directory, runs `systemctl --user daemon-reload`, enables and
starts **only** `we-never-meet-backup.timer`, and prints the timer status.
It does not touch `we-never-meet.service` (the main web service).

### Verify

```bash
systemctl --user status we-never-meet-backup.timer
systemctl --user list-timers we-never-meet-backup.timer
journalctl --user -u we-never-meet-backup.service -n 50
```

To run a backup now without waiting for the next scheduled time:

```bash
systemctl --user start we-never-meet-backup.service
```

### Disable

```bash
systemctl --user disable --now we-never-meet-backup.timer
```

The unit files in the systemd user directory can be removed manually after
disabling; the in-repo `ops/*.service` and `ops/*.timer` templates are not
deleted by the disable command.

### Failure Check

- Timer shows `inactive (dead)` or `failed` after install — inspect
  `journalctl --user -u we-never-meet-backup.timer` and
  `journalctl --user -u we-never-meet-backup.service` for the underlying
  error (path, permissions, missing `data/`).
- The service exits non-zero (for example `integrity_check` failed) — inspect
  the service journal first. A failed run may stop before writing the manifest;
  when a manifest exists, check the latest `we-never-meet-*.json` file for
  `integrity` and `counts`.
- `Persistent=true` only catches missed runs while the user systemd
  instance stays alive. After a long outage (logout, reboot) the missed
  run fires once on the next instance start.
