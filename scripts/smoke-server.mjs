#!/usr/bin/env node
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'

const tempDir = mkdtempSync(join(tmpdir(), 'we-never-meet-smoke-'))
const port = 35173
const child = spawn(process.execPath, ['server.mjs'], {
  env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), WNM_DB_PATH: join(tempDir, 'state.sqlite') },
  stdio: ['ignore', 'pipe', 'pipe'],
})

let stderr = ''
child.stderr.on('data', (chunk) => { stderr += chunk })

try {
  let health
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/healthz`)
      if (response.ok) {
        health = await response.json()
        break
      }
    } catch {
      // The server may still be starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  if (!health?.ok || !health?.dataReady) throw new Error(`health check failed: ${stderr}`)

  const rootResponse = await fetch(`http://127.0.0.1:${port}/`)
  const root = await rootResponse.text()
  if (!rootResponse.ok || !root.includes('<div id="root"></div>')) throw new Error('root route smoke failed')
  console.log('Server smoke passed')
} finally {
  child.kill('SIGTERM')
  await Promise.race([
    new Promise((resolve) => child.once('exit', resolve)),
    new Promise((resolve) => setTimeout(resolve, 2000)),
  ])
  rmSync(tempDir, { recursive: true, force: true })
}
