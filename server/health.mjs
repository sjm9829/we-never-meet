const requiredTables = ['groups', 'member_notes', 'participant_auth']

export function databaseHealth(db) {
  const quickCheck = db.prepare('pragma quick_check').get()?.quick_check
  const tableRows = db
    .prepare("select name from sqlite_master where type = 'table' and name in ('groups', 'member_notes', 'participant_auth')")
    .all()
  const availableTables = new Set(tableRows.map((row) => row.name))
  const dataReady = requiredTables.every((table) => availableTables.has(table))

  return {
    ok: quickCheck === 'ok' && dataReady,
    dataReady,
  }
}
