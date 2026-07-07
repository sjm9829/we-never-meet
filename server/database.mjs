import { chmodSync, mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

function ensureColumn(db, table, column, definition) {
  const rows = db.prepare(`pragma table_info(${table})`).all()
  if (rows.some((row) => row.name === column)) return
  db.exec(`alter table ${table} add column ${column} ${definition}`)
}

export function openDatabase({ dataDir, dbPath }) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 })
  chmodSync(dataDir, 0o700)

  const db = new DatabaseSync(dbPath)
  chmodSync(dbPath, 0o600)
  db.exec(`
    create table if not exists groups (
      share_id text primary key,
      owner_key text,
      member_key text not null,
      treasurer_key text not null,
      name text not null,
      month text not null,
      state text not null,
      created_at text not null default (datetime('now')),
      updated_at text not null default (datetime('now'))
    );

    create table if not exists participant_auth (
      share_id text not null,
      nickname_key text not null,
      participant_id text not null,
      salt text not null,
      password_hash text not null,
      created_at text not null default (datetime('now')),
      primary key (share_id, nickname_key)
    );

    create table if not exists member_notes (
      share_id text not null,
      author_participant_id text not null,
      subject_participant_id text not null,
      note text not null,
      updated_at text not null default (datetime('now')),
      primary key (share_id, author_participant_id, subject_participant_id)
    );
  `)

  ensureColumn(db, 'groups', 'owner_key', 'text')

  db.exec('pragma busy_timeout = 5000')

  return db
}
