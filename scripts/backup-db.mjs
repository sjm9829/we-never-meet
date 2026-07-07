#!/usr/bin/env node
import { chmodSync, mkdirSync, readdirSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { DatabaseSync } from 'node:sqlite'
import { basename, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const dataDir = resolve(root, 'data')
const defaultDbPath = resolve(dataDir, 'we-never-meet.sqlite')
const dbPath = process.env.WNM_DB_PATH ? resolve(process.env.WNM_DB_PATH) : defaultDbPath
const backupDir = process.env.WNM_BACKUP_DIR ? resolve(process.env.WNM_BACKUP_DIR) : resolve(dataDir, 'backups')
const keepCount = Number.parseInt(process.env.WNM_BACKUP_KEEP ?? '30', 10)

function timestamp() {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

function sqlString(value) {
  return `'${value.replaceAll("'", "''")}'`
}

function ensurePrivateDir(path) {
  mkdirSync(path, { recursive: true, mode: 0o700 })
  chmodSync(path, 0o700)
}

function tableCounts(database) {
  const tables = ['groups', 'participant_auth', 'member_notes']
  return Object.fromEntries(tables.map((table) => [table, database.prepare(`select count(*) as count from ${table}`).get().count]))
}

async function sha256(path) {
  return createHash('sha256').update(await readFile(path)).digest('hex')
}

function pruneOldBackups() {
  if (!Number.isFinite(keepCount) || keepCount < 1) return []
  const backups = readdirSync(backupDir)
    .filter((name) => /^we-never-meet-\d{8}T\d{6}Z\.sqlite$/.test(name))
    .sort()
  const stale = backups.slice(0, Math.max(0, backups.length - keepCount))
  for (const name of stale) {
    unlinkSync(resolve(backupDir, name))
    const manifestPath = resolve(backupDir, name.replace(/\.sqlite$/, '.json'))
    try {
      unlinkSync(manifestPath)
    } catch {
      // The DB backup is authoritative; a missing sidecar manifest is harmless.
    }
  }
  return stale
}

ensurePrivateDir(backupDir)

const stamp = timestamp()
const backupPath = resolve(backupDir, `we-never-meet-${stamp}.sqlite`)
const tempPath = `${backupPath}.tmp`
const manifestPath = resolve(backupDir, `we-never-meet-${stamp}.json`)

const source = new DatabaseSync(dbPath, { readOnly: true })
source.exec('pragma busy_timeout = 10000')
source.exec(`vacuum main into ${sqlString(tempPath)}`)
source.close()

renameSync(tempPath, backupPath)
chmodSync(backupPath, 0o600)

const backup = new DatabaseSync(backupPath, { readOnly: true })
const integrity = backup.prepare('pragma integrity_check').get().integrity_check
if (integrity !== 'ok') {
  backup.close()
  throw new Error(`backup integrity_check failed: ${integrity}`)
}
const counts = tableCounts(backup)
backup.close()

const sizeBytes = statSync(backupPath).size
const manifest = {
  createdAt: new Date().toISOString(),
  source: basename(dbPath),
  backup: basename(backupPath),
  sizeBytes,
  sha256: await sha256(backupPath),
  integrity,
  counts,
  pruned: pruneOldBackups(),
}

writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 })
chmodSync(manifestPath, 0o600)

console.log(
  JSON.stringify(
    {
      status: 'ok',
      backup: backupPath,
      manifest: manifestPath,
      sizeBytes,
      integrity,
      counts,
      pruned: manifest.pruned.length,
    },
    null,
    2,
  ),
)
