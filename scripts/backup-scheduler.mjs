#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const backupScript = fileURLToPath(new URL('./backup-db.mjs', import.meta.url))
const hourUtc = Number.parseInt(process.env.WNM_BACKUP_HOUR_UTC ?? '18', 10)
const minuteUtc = Number.parseInt(process.env.WNM_BACKUP_MINUTE_UTC ?? '30', 10)

function delayUntilNextRun(now = new Date()) {
  const next = new Date(now)
  next.setUTCHours(hourUtc, minuteUtc, 0, 0)
  if (next <= now) next.setUTCDate(next.getUTCDate() + 1)
  return next.getTime() - now.getTime()
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

function runBackup() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [backupScript], { env: process.env, stdio: 'inherit' })
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      if (code === 0) resolve()
      else reject(new Error(`backup exited with ${signal ?? code}`))
    })
  })
}

for (;;) {
  await wait(delayUntilNextRun())
  try {
    await runBackup()
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error))
  }
}
