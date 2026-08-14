#!/usr/bin/env node
import { DatabaseSync } from 'node:sqlite'
import { resolve } from 'node:path'

const dbPath = resolve(process.env.WNM_DB_PATH ?? '')
if (!process.env.WNM_DB_PATH) throw new Error('WNM_DB_PATH is required')

const db = new DatabaseSync(dbPath, { readOnly: true })
db.exec('pragma busy_timeout = 10000')
const integrity = db.prepare('pragma integrity_check').get()?.integrity_check
const counts = Object.fromEntries(
  ['groups', 'participant_auth', 'member_notes'].map((table) => [
    table,
    db.prepare(`select count(*) as count from ${table}`).get().count,
  ]),
)
db.close()

if (integrity !== 'ok') throw new Error(`integrity_check failed: ${integrity}`)
console.log(JSON.stringify({ status: 'ok', integrity, counts }))
