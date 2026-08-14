#!/usr/bin/env node
import { chmodSync, mkdirSync, renameSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { dirname, resolve } from 'node:path'

const sourcePath = process.env.WNM_DB_PATH ? resolve(process.env.WNM_DB_PATH) : ''
const snapshotPath = process.env.WNM_SNAPSHOT_PATH ? resolve(process.env.WNM_SNAPSHOT_PATH) : ''
if (!sourcePath || !snapshotPath) throw new Error('WNM_DB_PATH and WNM_SNAPSHOT_PATH are required')

mkdirSync(dirname(snapshotPath), { recursive: true, mode: 0o700 })
const tempPath = `${snapshotPath}.tmp`
rmSync(tempPath, { force: true })

const source = new DatabaseSync(sourcePath, { readOnly: true })
source.exec('pragma busy_timeout = 10000')
source.exec(`vacuum main into '${tempPath.replaceAll("'", "''")}'`)
source.close()

const snapshot = new DatabaseSync(tempPath, { readOnly: true })
const integrity = snapshot.prepare('pragma integrity_check').get()?.integrity_check
snapshot.close()
if (integrity !== 'ok') throw new Error(`snapshot integrity_check failed: ${integrity}`)

renameSync(tempPath, snapshotPath)
chmodSync(snapshotPath, 0o600)
console.log(JSON.stringify({ status: 'ok', integrity }))
