import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { openDatabase } from './database.mjs'
import { databaseHealth } from './health.mjs'

describe('databaseHealth', () => {
  it('fails closed when the persistent schema is absent', () => {
    const db = new DatabaseSync(':memory:')
    expect(databaseHealth(db)).toEqual({ ok: false, dataReady: false })
    db.close()
  })

  it('reports a healthy initialized database', () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'we-never-meet-health-'))
    try {
      const db = openDatabase({ dataDir, dbPath: join(dataDir, 'state.sqlite') })
      expect(databaseHealth(db)).toEqual({ ok: true, dataReady: true })
      db.close()
    } finally {
      rmSync(dataDir, { recursive: true, force: true })
    }
  })
})
