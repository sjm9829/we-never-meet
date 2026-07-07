import { chmodSync, createReadStream, mkdirSync, statSync } from 'node:fs'
import { createHash, pbkdf2Sync, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import { stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const distDir = resolve(root, 'dist')
const dataDir = resolve(root, 'data')
const dbPath = process.env.WNM_DB_PATH ? resolve(process.env.WNM_DB_PATH) : resolve(dataDir, 'we-never-meet.sqlite')
const host = process.env.HOST ?? '0.0.0.0'
const port = Number(process.env.PORT ?? 5173)
const maxJsonBytes = 512 * 1024
const sseKeepAliveMs = 25_000
const webSocketKeepAliveMs = 25_000
const streamTokenTtlMs = 60_000
const maxStreamTokens = 1000
const maxGroupStreams = 100
const groupStreams = new Map()
const streamTokens = new Map()
const ownerLoginAttempts = new Map()
const ownerLoginWindowMs = 10 * 60 * 1000
const ownerLoginMaxFailures = 8
const palette = ['#a9c7e8', '#e94b4b', '#e8b6d9', '#8fd39a', '#f3df8e', '#d8b4fe', '#80cbc4']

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

ensureColumn('groups', 'owner_key', 'text')

db.exec('pragma busy_timeout = 5000')

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

const noStoreCacheHeader = 'no-store, no-cache, must-revalidate, max-age=0'

function resolveRequestPath(url) {
  const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname)
  const normalized = normalize(pathname).replace(/^(\.\.[/\\])+/, '')
  const candidate = resolve(distDir, `.${normalized}`)
  if (!candidate.startsWith(distDir)) return null
  return candidate
}

async function pickFile(url) {
  const requested = resolveRequestPath(url)
  if (!requested) return null

  try {
    const stats = await stat(requested)
    if (stats.isFile()) return requested
    if (stats.isDirectory()) {
      const indexFile = join(requested, 'index.html')
      if (statSync(indexFile).isFile()) return indexFile
    }
  } catch {
    if (requested.startsWith(join(distDir, 'assets'))) return null
    return join(distDir, 'index.html')
  }

  return join(distDir, 'index.html')
}

function cacheHeader() {
  return noStoreCacheHeader
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let raw = ''
    request.setEncoding('utf8')
    request.on('data', (chunk) => {
      raw += chunk
      if (raw.length > maxJsonBytes) {
        reject(new Error('request body too large'))
        request.destroy()
      }
    })
    request.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        reject(new Error('invalid json'))
      }
    })
    request.on('error', reject)
  })
}

function sendJson(response, status, body) {
  const payload = JSON.stringify(body)
  response.writeHead(status, {
    'Cache-Control': 'no-cache',
    'Content-Length': String(Buffer.byteLength(payload)),
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Served-By': 'we-never-meet-api',
  })
  response.end(payload)
}

function accessKeyFromRequest(request, url, body = {}) {
  const headerAccessKey = request.headers['x-wnm-access-key']
  return (
    (Array.isArray(headerAccessKey) ? headerAccessKey[0] : headerAccessKey) ??
    url.searchParams.get('accessKey') ??
    (typeof body.accessKey === 'string' ? body.accessKey : '')
  )
}

function headerValue(request, name) {
  const value = request.headers[name]
  return Array.isArray(value) ? value[0] : value
}

function requestIp(request) {
  const forwarded = headerValue(request, 'x-forwarded-for')
  return forwarded?.split(',')[0]?.trim() || request.socket.remoteAddress || 'unknown'
}

function ownerLoginAttemptKey(request, shareId, nicknameKey) {
  return `${requestIp(request)}:${shareId}:${nicknameKey}`
}

function ownerLoginLimited(key) {
  const attempt = ownerLoginAttempts.get(key)
  if (!attempt) return false
  if (Date.now() - attempt.firstAt > ownerLoginWindowMs) {
    ownerLoginAttempts.delete(key)
    return false
  }
  return attempt.failures >= ownerLoginMaxFailures
}

function recordOwnerLoginFailure(key) {
  const now = Date.now()
  const attempt = ownerLoginAttempts.get(key)
  if (!attempt || now - attempt.firstAt > ownerLoginWindowMs) {
    ownerLoginAttempts.set(key, { firstAt: now, failures: 1 })
    return
  }
  attempt.failures += 1
}

function ensureColumn(table, column, definition) {
  const rows = db.prepare(`pragma table_info(${table})`).all()
  if (rows.some((row) => row.name === column)) return
  db.exec(`alter table ${table} add column ${column} ${definition}`)
}

function sendSse(response, event, data) {
  response.write(`event: ${event}\n`)
  response.write(`data: ${JSON.stringify(data)}\n\n`)
}

function writeWebSocketFrame(socket, opcode, payload = '') {
  const payloadBuffer = Buffer.from(payload)
  const length = payloadBuffer.length
  const headerLength = length < 126 ? 2 : length <= 0xffff ? 4 : 10
  const frame = Buffer.allocUnsafe(headerLength + length)
  frame[0] = 0x80 | opcode

  if (length < 126) {
    frame[1] = length
  } else if (length <= 0xffff) {
    frame[1] = 126
    frame.writeUInt16BE(length, 2)
  } else {
    frame[1] = 127
    frame.writeBigUInt64BE(BigInt(length), 2)
  }

  payloadBuffer.copy(frame, headerLength)
  socket.write(frame)
}

function sendStreamEvent(stream, event, data) {
  if (stream.type === 'websocket') {
    writeWebSocketFrame(stream.socket, 0x1, JSON.stringify({ event, ...data }))
    return
  }

  sendSse(stream.response, event, data)
}

function closeStream(stream) {
  if (stream.type === 'websocket') {
    writeWebSocketFrame(stream.socket, 0x8)
    stream.socket.end()
    return
  }

  stream.response.end()
}

function rowFromState(state) {
  return {
    owner_key: state.ownerKey,
    member_key: state.memberKey,
    treasurer_key: state.treasurerKey,
  }
}

function subscribeGroupStream(shareId, response, participantId, accessKey) {
  const streams = groupStreams.get(shareId) ?? new Set()
  const stream = { type: 'sse', response, participantId, accessKey }
  streams.add(stream)
  groupStreams.set(shareId, streams)

  const keepAlive = setInterval(() => {
    response.write(': keepalive\n\n')
  }, sseKeepAliveMs)

  response.on('close', () => {
    clearInterval(keepAlive)
    streams.delete(stream)
    if (streams.size === 0) groupStreams.delete(shareId)
  })

  return stream
}

function subscribeGroupSocket(shareId, socket, participantId, accessKey) {
  const streams = groupStreams.get(shareId) ?? new Set()
  if (streams.size >= maxGroupStreams) {
    writeWebSocketFrame(socket, 0x8)
    socket.end()
    return null
  }
  const stream = { type: 'websocket', socket, participantId, accessKey }
  streams.add(stream)
  groupStreams.set(shareId, streams)

  const keepAlive = setInterval(() => {
    sendStreamEvent(stream, 'keepalive', {})
  }, webSocketKeepAliveMs)

  const cleanup = () => {
    clearInterval(keepAlive)
    streams.delete(stream)
    if (streams.size === 0) groupStreams.delete(shareId)
  }

  socket.on('data', (chunk) => {
    if ((chunk[0] & 0x0f) === 0x8) socket.end()
  })
  socket.on('close', cleanup)
  socket.on('error', cleanup)

  return stream
}

function broadcastGroupUpdate(state) {
  const streams = groupStreams.get(state.shareId)
  if (!streams) return

  for (const stream of [...streams]) {
    const currentRole = accessRoleFor(rowFromState(state), state, stream.accessKey)
    if (!currentRole) {
      sendStreamEvent(stream, 'invalidated', {})
      closeStream(stream)
      continue
    }
    if (stream.participantId && !activeParticipantExists(state, stream.participantId)) {
      sendStreamEvent(stream, 'removed', {})
      closeStream(stream)
      continue
    }
    sendStreamEvent(stream, 'group', { state: stateForRole(state, currentRole) })
  }
}

function pruneExpiredStreamTokens() {
  const now = Date.now()
  for (const [token, record] of streamTokens) {
    if (record.expiresAt <= now) streamTokens.delete(token)
  }
}

function createStreamToken(shareId, participantId, accessKey) {
  pruneExpiredStreamTokens()
  while (streamTokens.size >= maxStreamTokens) {
    const oldestToken = streamTokens.keys().next().value
    if (!oldestToken) break
    streamTokens.delete(oldestToken)
  }
  const token = randomBytes(32).toString('hex')
  streamTokens.set(token, {
    shareId,
    participantId,
    accessKey,
    expiresAt: Date.now() + streamTokenTtlMs,
  })
  return token
}

function consumeStreamToken(token, shareId) {
  pruneExpiredStreamTokens()
  const record = streamTokens.get(token)
  streamTokens.delete(token)
  if (!record || record.shareId !== shareId || record.expiresAt <= Date.now()) return null
  return record
}

function getGroupRow(shareId) {
  return db
    .prepare('select share_id, owner_key, member_key, treasurer_key, name, month, state from groups where share_id = ?')
    .get(shareId)
}

function normalizeNickname(nickname) {
  return nickname.trim().toLocaleLowerCase('ko-KR')
}

function normalizeDueTargetAmount(value) {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount) || amount < 0) return 0
  return Math.round(amount)
}

function normalizeDueTargets(targets, participants) {
  const participantIds = new Set((Array.isArray(participants) ? participants : []).map((participant) => participant.id))
  const seen = new Set()
  return (Array.isArray(targets) ? targets : []).flatMap((target) => {
    if (!participantIds.has(target?.participantId) || seen.has(target.participantId)) return []
    seen.add(target.participantId)
    return [{ participantId: target.participantId, monthlyAmount: normalizeDueTargetAmount(target.monthlyAmount) }]
  })
}

function validPassword(password) {
  return typeof password === 'string' && password.trim().length >= 4 && password.length <= 100
}

function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return {
    salt,
    passwordHash: pbkdf2Sync(password, salt, 120_000, 32, 'sha256').toString('hex'),
  }
}

function verifyPassword(password, authRow) {
  const { passwordHash } = hashPassword(password, authRow.salt)
  const left = Buffer.from(passwordHash, 'hex')
  const right = Buffer.from(authRow.password_hash, 'hex')
  return left.length === right.length && timingSafeEqual(left, right)
}

function getParticipantAuth(shareId, nicknameKey) {
  return db
    .prepare('select participant_id, salt, password_hash from participant_auth where share_id = ? and nickname_key = ?')
    .get(shareId, nicknameKey)
}

function insertParticipantAuth(shareId, nicknameKey, participantId, password) {
  const { salt, passwordHash } = hashPassword(password)
  db.prepare(`
    insert into participant_auth (share_id, nickname_key, participant_id, salt, password_hash)
    values (?, ?, ?, ?, ?)
    on conflict(share_id, nickname_key) do nothing
  `).run(shareId, nicknameKey, participantId, salt, passwordHash)
}

function runTransaction(operation) {
  db.exec('begin immediate')
  try {
    const result = operation()
    db.exec('commit')
    return result
  } catch (error) {
    db.exec('rollback')
    throw error
  }
}

function resetParticipantPassword(shareId, nicknameKey, participantId, password) {
  const { salt, passwordHash } = hashPassword(password)
  db.prepare(`
    insert into participant_auth (share_id, nickname_key, participant_id, salt, password_hash)
    values (?, ?, ?, ?, ?)
    on conflict(share_id, nickname_key) do update set
      participant_id = excluded.participant_id,
      salt = excluded.salt,
      password_hash = excluded.password_hash
  `).run(shareId, nicknameKey, participantId, salt, passwordHash)
}

function defaultSettings() {
  return {
    canTreasurerCopyMemberLink: true,
    canMembersCopyMemberLink: true,
  }
}

function normalizeGroupCode(groupCode) {
  const trimmed = String(groupCode ?? '').trim()
  if (!trimmed) return ''
  return trimmed.startsWith('room-') || trimmed === 'sample-group' ? trimmed : `room-${trimmed}`
}

function parseState(row) {
  return normalizeState(row, JSON.parse(row.state))
}

function normalizeState(row, state, role = 'owner') {
  if (!state || typeof state !== 'object') return state
  const canUsePayloadKeys = role === 'owner'
  const ownerKey = canUsePayloadKeys && typeof state.ownerKey === 'string' && state.ownerKey ? state.ownerKey : row.owner_key || row.treasurer_key
  const treasurerParticipantId =
    typeof state.treasurerParticipantId === 'string' &&
    state.participants?.some((participant) => participant?.id === state.treasurerParticipantId && participantIsActive(participant))
      ? state.treasurerParticipantId
      : undefined
  return {
    ...state,
    ownerKey,
    ownerParticipantId:
      typeof state.ownerParticipantId === 'string' && state.ownerParticipantId
        ? state.ownerParticipantId
        : state.participants?.[0]?.id ?? '',
    memberKey: canUsePayloadKeys && typeof state.memberKey === 'string' && state.memberKey ? state.memberKey : row.member_key,
    treasurerKey: canUsePayloadKeys && typeof state.treasurerKey === 'string' && state.treasurerKey ? state.treasurerKey : row.treasurer_key,
    settings: {
      ...defaultSettings(),
      ...(state.settings && typeof state.settings === 'object' ? state.settings : {}),
    },
    blockedNicknameKeys: Array.isArray(state.blockedNicknameKeys) ? state.blockedNicknameKeys : [],
    incomes: Array.isArray(state.incomes) ? state.incomes : [],
    dueTargets: normalizeDueTargets(state.dueTargets, state.participants ?? []),
    treasurerParticipantId,
  }
}

function validGroupState(state, shareId) {
  return (
    state &&
    typeof state === 'object' &&
    state.shareId === shareId &&
    typeof state.ownerKey === 'string' &&
    state.ownerKey.length > 0 &&
    typeof state.ownerParticipantId === 'string' &&
    state.ownerParticipantId.length > 0 &&
    typeof state.memberKey === 'string' &&
    state.memberKey.length > 0 &&
    typeof state.treasurerKey === 'string' &&
    state.treasurerKey.length > 0 &&
    (state.treasurerParticipantId === undefined || typeof state.treasurerParticipantId === 'string') &&
    typeof state.name === 'string' &&
    state.settings &&
    typeof state.settings === 'object' &&
    typeof state.settings.canTreasurerCopyMemberLink === 'boolean' &&
    typeof state.settings.canMembersCopyMemberLink === 'boolean' &&
    typeof state.month === 'string' &&
    Array.isArray(state.participants) &&
    Array.isArray(state.blockedNicknameKeys) &&
    Array.isArray(state.availability) &&
    Array.isArray(state.meetups) &&
    Array.isArray(state.dues) &&
    Array.isArray(state.incomes) &&
    Array.isArray(state.dueTargets) &&
    Array.isArray(state.expenses) &&
    Array.isArray(state.specialDays)
  )
}

function accessRoleFor(row, state, accessKey) {
  if (accessKey === row.owner_key || accessKey === state.ownerKey) return 'owner'
  if (activeTreasurerParticipantId(state) && (accessKey === row.treasurer_key || accessKey === state.treasurerKey)) return 'treasurer'
  if (accessKey === row.member_key || accessKey === state.memberKey) return 'member'
  return null
}

function stateForRole(state, role) {
  if (role === 'owner') return state
  if (role === 'treasurer') {
    const visibleState = { ...state }
    delete visibleState.ownerKey
    if (!state.settings.canTreasurerCopyMemberLink) delete visibleState.memberKey
    return visibleState
  }
  const visibleState = { ...state }
  delete visibleState.ownerKey
  delete visibleState.treasurerKey
  if (!state.settings.canMembersCopyMemberLink) {
    // Keep the current member key usable for saves, but do not expose it for link-copy policy.
    visibleState.memberKey = state.memberKey
  }
    return visibleState
}

function sameJson(left, right) {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null)
}

function activeParticipants(participants) {
  return participants.filter((participant) => !participant?.leftAt)
}

function participantIsActive(participant) {
  return Boolean(participant && !participant.leftAt)
}

function mergeParticipants(existingParticipants, nextParticipants, actorParticipantId, allowActorProfileUpdate = false) {
  const byId = new Map()
  for (const participant of existingParticipants) {
    byId.set(participant.id, participant)
  }
  for (const participant of nextParticipants) {
    if (!participant?.id) continue
    if (!byId.has(participant.id)) {
      byId.set(participant.id, participant)
      continue
    }
    if (allowActorProfileUpdate && actorParticipantId && participant.id === actorParticipantId) {
      const existingParticipant = byId.get(participant.id)
      byId.set(participant.id, {
        ...existingParticipant,
        nickname: participant.nickname,
        color: participant.color,
      })
    }
  }
  return [...byId.values()]
}

function dedupeAvailability(availability) {
  const seen = new Set()
  return availability.filter((entry) => {
    const key = `${entry?.participantId ?? ''}:${entry?.date ?? ''}`
    if (!entry?.id || !entry?.participantId || !entry?.date || seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function mergeMemberAvailability(existingAvailability, nextAvailability, actorParticipantId) {
  if (!actorParticipantId) {
    return dedupeAvailability([...existingAvailability, ...nextAvailability])
  }

  return dedupeAvailability([
    ...existingAvailability.filter((entry) => entry.participantId !== actorParticipantId),
    ...nextAvailability.filter((entry) => entry.participantId === actorParticipantId),
  ])
}

function mergeMemberState(existingState, nextState, actorParticipantId, allowActorProfileUpdate = false) {
  return {
    ...existingState,
    month: existingState.month,
    participants: mergeParticipants(existingState.participants, nextState.participants, actorParticipantId, allowActorProfileUpdate),
    availability: mergeMemberAvailability(existingState.availability, nextState.availability, actorParticipantId),
  }
}

function mergeTreasurerState(existingState, nextState, actorParticipantId, allowActorProfileUpdate = false) {
  return {
    ...existingState,
    month: existingState.month,
    meetups: nextState.meetups,
    participants: mergeParticipants(existingState.participants, nextState.participants, actorParticipantId, allowActorProfileUpdate),
    dues: nextState.dues,
    dueTargets: normalizeDueTargets(nextState.dueTargets, nextState.participants),
    expenses: nextState.expenses,
    specialDays: nextState.specialDays,
    availability: actorParticipantId
      ? mergeMemberAvailability(existingState.availability, nextState.availability, actorParticipantId)
      : dedupeAvailability([...existingState.availability, ...nextState.availability]),
  }
}

function mergeOwnerState(existingState, nextState, actorParticipantId) {
  const participantIds = new Set(nextState.participants.map((participant) => participant.id))
  const activeParticipantIds = new Set(activeParticipants(nextState.participants).map((participant) => participant.id))
  return {
    ...nextState,
    month: existingState.month,
    availability: dedupeAvailability(
      (actorParticipantId
        ? mergeMemberAvailability(existingState.availability, nextState.availability, actorParticipantId)
        : nextState.availability
      ).filter((entry) => activeParticipantIds.has(entry.participantId)),
    ),
    dues: nextState.dues.filter((entry) => participantIds.has(entry.participantId)),
    dueTargets: normalizeDueTargets(nextState.dueTargets, nextState.participants),
  }
}

function memberUpdateAllowed(existingState, nextState) {
  return (
    sameJson(nextState.shareId, existingState.shareId) &&
    sameJson(nextState.ownerKey, existingState.ownerKey) &&
    sameJson(nextState.ownerParticipantId, existingState.ownerParticipantId) &&
    sameJson(nextState.memberKey, existingState.memberKey) &&
    sameJson(nextState.treasurerKey, existingState.treasurerKey) &&
    sameJson(nextState.treasurerParticipantId, existingState.treasurerParticipantId) &&
    sameJson(nextState.settings, existingState.settings) &&
    sameJson(nextState.name, existingState.name) &&
    sameJson(nextState.blockedNicknameKeys, existingState.blockedNicknameKeys) &&
    sameJson(nextState.meetups, existingState.meetups) &&
    sameJson(nextState.dues, existingState.dues) &&
    sameJson(nextState.expenses, existingState.expenses) &&
    sameJson(nextState.specialDays, existingState.specialDays)
  )
}

function treasurerUpdateAllowed(existingState, nextState) {
  return (
    sameJson(nextState.shareId, existingState.shareId) &&
    sameJson(nextState.ownerKey, existingState.ownerKey) &&
    sameJson(nextState.ownerParticipantId, existingState.ownerParticipantId) &&
    sameJson(nextState.memberKey, existingState.memberKey) &&
    sameJson(nextState.treasurerKey, existingState.treasurerKey) &&
    sameJson(nextState.treasurerParticipantId, existingState.treasurerParticipantId) &&
    sameJson(nextState.settings, existingState.settings) &&
    sameJson(nextState.name, existingState.name) &&
    sameJson(nextState.blockedNicknameKeys, existingState.blockedNicknameKeys)
  )
}

function participantExists(state, participantId) {
  return state.participants.some((participant) => participant.id === participantId)
}

function activeParticipantExists(state, participantId) {
  return state.participants.some((participant) => participant.id === participantId && participantIsActive(participant))
}

function activeTreasurerParticipantId(state) {
  const treasurerParticipantId = state.treasurerParticipantId
  return treasurerParticipantId && activeParticipantExists(state, treasurerParticipantId) ? treasurerParticipantId : undefined
}

function rotateTreasurerKey() {
  return `treasurer-${randomBytes(16).toString('hex')}`
}

function reconcileOwnerTreasurerAssignment(existingState, nextState) {
  const previousTreasurerParticipantId = activeTreasurerParticipantId(existingState)
  const requestedTreasurerParticipantId =
    typeof nextState.treasurerParticipantId === 'string' && activeParticipantExists(nextState, nextState.treasurerParticipantId)
      ? nextState.treasurerParticipantId
      : undefined
  if (requestedTreasurerParticipantId) {
    return {
      ...nextState,
      treasurerParticipantId: requestedTreasurerParticipantId,
      treasurerKey:
        requestedTreasurerParticipantId === previousTreasurerParticipantId ? existingState.treasurerKey : rotateTreasurerKey(),
    }
  }
  if (!previousTreasurerParticipantId) return { ...nextState, treasurerParticipantId: undefined }
  return {
    ...nextState,
    treasurerParticipantId: undefined,
    treasurerKey: rotateTreasurerKey(),
  }
}

function participantNicknamesUnique(state) {
  const seen = new Set()
  for (const participant of activeParticipants(state.participants)) {
    const nicknameKey = normalizeNickname(participant.nickname ?? '')
    if (!nicknameKey || seen.has(nicknameKey)) return false
    seen.add(nicknameKey)
  }
  return true
}

function participantProfileChanged(existingState, nextState, actorParticipantId) {
  if (!actorParticipantId) return false
  const existingParticipant = existingState.participants.find((participant) => participant.id === actorParticipantId)
  const nextParticipant = nextState.participants.find((participant) => participant.id === actorParticipantId)
  if (!existingParticipant || !nextParticipant) return false
  return (
    normalizeNickname(existingParticipant.nickname) !== normalizeNickname(nextParticipant.nickname) ||
    existingParticipant.color !== nextParticipant.color
  )
}

function participantPasswordValidForProfileChange(shareId, existingState, actorParticipantId, password) {
  const existingParticipant = existingState.participants.find((participant) => participant.id === actorParticipantId)
  if (!participantIsActive(existingParticipant) || !validPassword(password)) return false
  const authRow = getParticipantAuth(shareId, normalizeNickname(existingParticipant.nickname))
  return Boolean(
    authRow &&
    authRow.participant_id === actorParticipantId &&
    verifyPassword(password, authRow),
  )
}

function deleteParticipantPrivateData(shareId, removedParticipantIds) {
  if (removedParticipantIds.length === 0) return
  const deleteAuth = db.prepare('delete from participant_auth where share_id = ? and participant_id = ?')
  const deleteAuthoredNotes = db.prepare('delete from member_notes where share_id = ? and author_participant_id = ?')
  const deleteSubjectNotes = db.prepare('delete from member_notes where share_id = ? and subject_participant_id = ?')
  for (const participantId of removedParticipantIds) {
    deleteAuth.run(shareId, participantId)
    deleteAuthoredNotes.run(shareId, participantId)
    deleteSubjectNotes.run(shareId, participantId)
  }
}

function removeParticipantFromState(state, participantId) {
  const nextState = {
    ...state,
    participants: state.participants.map((participant) =>
      participant.id === participantId
        ? { ...participant, leftAt: new Date().toISOString(), removalType: 'left' }
        : participant,
    ),
    availability: state.availability.filter((entry) => entry.participantId !== participantId),
  }
  if (participantId !== activeTreasurerParticipantId(state)) return nextState
  return {
    ...nextState,
    treasurerParticipantId: undefined,
    treasurerKey: rotateTreasurerKey(),
  }
}

function leaveParticipant(shareId, state, participantId) {
  const nextState = removeParticipantFromState(state, participantId)
  db.exec('begin immediate')
  try {
    deleteParticipantPrivateData(shareId, [participantId])
    upsertGroup(nextState)
    db.exec('commit')
    return nextState
  } catch (error) {
    db.exec('rollback')
    throw error
  }
}

function transferOwner(state, targetParticipantId) {
  const activeTreasurerId = activeTreasurerParticipantId(state)
  const ownerTransferTouchesTreasurer =
    targetParticipantId === activeTreasurerId || state.ownerParticipantId === activeTreasurerId
  const nextState = {
    ...state,
    ownerKey: `owner-${randomBytes(16).toString('hex')}`,
    ownerParticipantId: targetParticipantId,
    treasurerParticipantId: ownerTransferTouchesTreasurer ? undefined : state.treasurerParticipantId,
    treasurerKey: ownerTransferTouchesTreasurer ? rotateTreasurerKey() : state.treasurerKey,
  }
  upsertGroup(nextState)
  return nextState
}

function syncParticipantAuthNicknames(shareId, existingState, nextState) {
  const nextById = new Map(nextState.participants.map((participant) => [participant.id, participant]))
  const updateAuth = db.prepare(`
    update participant_auth
    set nickname_key = ?
    where share_id = ? and participant_id = ? and nickname_key = ?
  `)
  for (const participant of existingState.participants) {
    const nextParticipant = nextById.get(participant.id)
    if (!nextParticipant) continue
    const oldNicknameKey = normalizeNickname(participant.nickname)
    const nextNicknameKey = normalizeNickname(nextParticipant.nickname)
    if (oldNicknameKey === nextNicknameKey) continue
    const conflict = getParticipantAuth(shareId, nextNicknameKey)
    if (conflict && conflict.participant_id !== participant.id) throw new Error('nickname already in use')
    const result = updateAuth.run(nextNicknameKey, shareId, participant.id, oldNicknameKey)
    if (result.changes === 0) {
      db.prepare(`
        update participant_auth
        set nickname_key = ?
        where share_id = ? and participant_id = ?
      `).run(nextNicknameKey, shareId, participant.id)
    }
  }
}

function upsertGroup(state) {
  db.prepare(`
    insert into groups (share_id, owner_key, member_key, treasurer_key, name, month, state, updated_at)
    values (?, ?, ?, ?, ?, ?, ?, datetime('now'))
    on conflict(share_id) do update set
      owner_key = excluded.owner_key,
      member_key = excluded.member_key,
      treasurer_key = excluded.treasurer_key,
      name = excluded.name,
      month = excluded.month,
      state = excluded.state,
      updated_at = datetime('now')
  `).run(
    state.shareId,
    state.ownerKey,
    state.memberKey,
    state.treasurerKey,
    state.name,
    state.month,
    JSON.stringify(state),
  )
}

function getMemberNotes(shareId, authorParticipantId) {
  return db
    .prepare(`
      select subject_participant_id, note, updated_at
      from member_notes
      where share_id = ? and author_participant_id = ?
      order by updated_at desc
    `)
    .all(shareId, authorParticipantId)
    .map((row) => ({
      subjectParticipantId: row.subject_participant_id,
      note: row.note,
      updatedAt: row.updated_at,
    }))
}

function upsertMemberNote(shareId, authorParticipantId, subjectParticipantId, note) {
  const trimmed = note.trim()
  if (!trimmed) {
    db.prepare(`
      delete from member_notes
      where share_id = ? and author_participant_id = ? and subject_participant_id = ?
    `).run(shareId, authorParticipantId, subjectParticipantId)
    return
  }

  db.prepare(`
    insert into member_notes (share_id, author_participant_id, subject_participant_id, note, updated_at)
    values (?, ?, ?, ?, datetime('now'))
    on conflict(share_id, author_participant_id, subject_participant_id) do update set
      note = excluded.note,
      updated_at = datetime('now')
  `).run(shareId, authorParticipantId, subjectParticipantId, trimmed.slice(0, 500))
}

async function handleApi(request, response) {
  const url = new URL(request.url, 'http://localhost')
  if (url.pathname === '/api/owner-login' || url.pathname === '/api/owner-recovery') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    try {
      const body = await readJson(request)
      const shareId = normalizeGroupCode(body.groupCode)
      const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (!shareId || !nickname || !validPassword(password)) {
        sendJson(response, 400, { error: 'owner credentials invalid' })
        return true
      }
      const nicknameKey = normalizeNickname(nickname)
      const attemptKey = ownerLoginAttemptKey(request, shareId, nicknameKey)
      if (ownerLoginLimited(attemptKey)) {
        sendJson(response, 429, { error: 'too many owner login attempts' })
        return true
      }

      const row = getGroupRow(shareId)
      if (!row) {
        recordOwnerLoginFailure(attemptKey)
        sendJson(response, 403, { error: 'owner credentials invalid' })
        return true
      }

      const state = parseState(row)
      const authRow = getParticipantAuth(shareId, nicknameKey)
      const owner = state.participants.find((participant) => participant.id === state.ownerParticipantId)
      if (
        !owner ||
        normalizeNickname(owner.nickname) !== nicknameKey ||
        !authRow ||
        authRow.participant_id !== state.ownerParticipantId ||
        !verifyPassword(password, authRow)
      ) {
        recordOwnerLoginFailure(attemptKey)
        sendJson(response, 403, { error: 'owner credentials invalid' })
        return true
      }

      ownerLoginAttempts.delete(attemptKey)
      sendJson(response, 200, { state: stateForRole(state, 'owner'), participantId: state.ownerParticipantId })
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  const [, resource, shareId, childResource] = url.pathname.match(/^\/api\/(groups)\/([^/]+)(?:\/(events|participants|participant-leave|participant-password|notes|owner-link|owner-transfer|stream-token))?$/) ?? []
  if (resource !== 'groups' || !shareId) {
    sendJson(response, 404, { error: 'not found' })
    return true
  }

  if (childResource === 'stream-token') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    const accessKey = headerValue(request, 'x-wnm-access-key') ?? ''
    const participantId = headerValue(request, 'x-wnm-participant-id') ?? ''
    const row = getGroupRow(shareId)
    if (!row) {
      sendJson(response, 404, { error: 'group not found' })
      return true
    }
    const state = parseState(row)
    if (!accessRoleFor(row, state, accessKey)) {
      sendJson(response, 403, { error: 'invalid access key' })
      return true
    }
    const role = accessRoleFor(row, state, accessKey)
    const assignedTreasurerParticipantId = activeTreasurerParticipantId(state)
    if (role === 'treasurer' && assignedTreasurerParticipantId && participantId !== assignedTreasurerParticipantId) {
      sendJson(response, 403, { error: 'treasurer participant required' })
      return true
    }
    if (participantId && !activeParticipantExists(state, participantId)) {
      sendJson(response, 403, { error: 'invalid participant' })
      return true
    }

    sendJson(response, 200, { token: createStreamToken(shareId, participantId, accessKey) })
    return true
  }

  if (childResource === 'events') {
    if (request.method !== 'GET') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    const accessKey = accessKeyFromRequest(request, url)
    const row = getGroupRow(shareId)
    if (!row) {
      sendJson(response, 404, { error: 'group not found' })
      return true
    }
    const state = parseState(row)
    const role = accessRoleFor(row, state, accessKey)
    if (!role) {
      sendJson(response, 403, { error: 'invalid access key' })
      return true
    }
    const participantId = headerValue(request, 'x-wnm-participant-id') ?? ''
    const assignedTreasurerParticipantId = activeTreasurerParticipantId(state)
    if (role === 'treasurer' && assignedTreasurerParticipantId && participantId !== assignedTreasurerParticipantId) {
      sendJson(response, 403, { error: 'treasurer participant required' })
      return true
    }

    response.writeHead(200, {
      'Cache-Control': 'no-cache',
      'Content-Type': 'text/event-stream; charset=utf-8',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
      'X-Served-By': 'we-never-meet-api',
    })
    const stream = subscribeGroupStream(shareId, response, participantId, accessKey)
    sendStreamEvent(stream, 'group', { state: stateForRole(state, role) })
    return true
  }

  if (childResource === 'owner-link') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    try {
      const accessKey = accessKeyFromRequest(request, url)
      const row = getGroupRow(shareId)
      if (!row) {
        sendJson(response, 404, { error: 'group not found' })
        return true
      }

      const state = parseState(row)
      if (accessRoleFor(row, state, accessKey) !== 'owner') {
        sendJson(response, 403, { error: 'owner access required' })
        return true
      }

      const nextState = {
        ...state,
        ownerKey: `owner-${randomBytes(16).toString('hex')}`,
      }
      const currentOwnerKey = row.owner_key || state.ownerKey
      const result = db
        .prepare(`
          update groups
          set owner_key = ?, state = ?, updated_at = datetime('now')
          where share_id = ?
            and (owner_key = ? or (owner_key is null and ? = ?))
        `)
        .run(
          nextState.ownerKey,
          JSON.stringify(nextState),
          shareId,
          accessKey,
          accessKey,
          currentOwnerKey,
        )
      if (result.changes !== 1) {
        sendJson(response, 409, { error: 'owner link already changed' })
        return true
      }

      broadcastGroupUpdate(nextState)
      sendJson(response, 200, { state: stateForRole(nextState, 'owner') })
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  if (childResource === 'owner-transfer') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    try {
      const body = await readJson(request)
      const accessKey = accessKeyFromRequest(request, url, body)
      const targetParticipantId = typeof body.targetParticipantId === 'string' ? body.targetParticipantId : ''
      if (!targetParticipantId) {
        sendJson(response, 400, { error: 'new owner participant required' })
        return true
      }

      const row = getGroupRow(shareId)
      if (!row) {
        sendJson(response, 404, { error: 'group not found' })
        return true
      }

      const state = parseState(row)
      if (accessRoleFor(row, state, accessKey) !== 'owner') {
        sendJson(response, 403, { error: 'owner access required' })
        return true
      }
      if (targetParticipantId === state.ownerParticipantId || !activeParticipantExists(state, targetParticipantId)) {
        sendJson(response, 403, { error: 'new owner participant invalid' })
        return true
      }

      const nextState = transferOwner(state, targetParticipantId)
      broadcastGroupUpdate(nextState)
      sendJson(response, 200, { state: stateForRole(nextState, 'member') })
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  if (childResource === 'participants') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    try {
      const body = await readJson(request)
      const accessKey = accessKeyFromRequest(request, url, body)
      const nickname = typeof body.nickname === 'string' ? body.nickname.trim() : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (!nickname || !validPassword(password)) {
        sendJson(response, 400, { error: 'nickname and password required' })
        return true
      }

      const result = runTransaction(() => {
        const row = getGroupRow(shareId)
        if (!row) {
          return { status: 404, body: { error: 'group not found' } }
        }
        const state = parseState(row)
        const role = accessRoleFor(row, state, accessKey)
        if (!role) {
          return { status: 403, body: { error: 'invalid access key' } }
        }
        const assignedTreasurerParticipantId = activeTreasurerParticipantId(state)

        const nicknameKey = normalizeNickname(nickname)
        if (state.blockedNicknameKeys.includes(nicknameKey)) {
          return { status: 403, body: { error: 'participant removed' } }
        }
        const authRow = getParticipantAuth(shareId, nicknameKey)
        if (authRow && !verifyPassword(password, authRow)) {
          return { status: 403, body: { error: 'invalid nickname password' } }
        }

        const existingParticipant = state.participants.find(
          (participant) => participantIsActive(participant) && normalizeNickname(participant.nickname) === nicknameKey,
        )

        if (existingParticipant) {
          if (role === 'treasurer' && assignedTreasurerParticipantId && existingParticipant.id !== assignedTreasurerParticipantId) {
            return { status: 403, body: { error: 'treasurer already assigned' } }
          }
          if (role === 'treasurer' && !assignedTreasurerParticipantId) {
            return { status: 403, body: { error: 'treasurer participant required' } }
          }
          if (!authRow) insertParticipantAuth(shareId, nicknameKey, existingParticipant.id, password)
          return { status: 200, body: { state: stateForRole(state, role), participantId: existingParticipant.id } }
        }

        if (role === 'treasurer') {
          return { status: 403, body: { error: assignedTreasurerParticipantId ? 'treasurer already assigned' : 'treasurer participant required' } }
        }

        const participant = {
          id: randomUUID(),
          nickname,
          color: palette[activeParticipants(state.participants).length % palette.length],
        }
        const nextState = {
          ...state,
          participants: [...state.participants, participant],
        }
        insertParticipantAuth(shareId, nicknameKey, participant.id, password)
        upsertGroup(nextState)
        return {
          status: 200,
          body: { state: stateForRole(nextState, role), participantId: participant.id },
          broadcast: nextState,
        }
      })

      if (result.broadcast) broadcastGroupUpdate(result.broadcast)
      sendJson(response, result.status, result.body)
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  if (childResource === 'participant-password') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    try {
      const body = await readJson(request)
      const accessKey = accessKeyFromRequest(request, url, body)
      const participantId = typeof body.participantId === 'string' ? body.participantId : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (!participantId || !validPassword(password)) {
        sendJson(response, 400, { error: 'participant and password required' })
        return true
      }

      const row = getGroupRow(shareId)
      if (!row) {
        sendJson(response, 404, { error: 'group not found' })
        return true
      }

      const state = parseState(row)
      if (accessRoleFor(row, state, accessKey) !== 'owner') {
        sendJson(response, 403, { error: 'owner access required' })
        return true
      }

      const participant = state.participants.find((candidate) => candidate.id === participantId)
      if (!participantIsActive(participant)) {
        sendJson(response, 403, { error: 'invalid participant' })
        return true
      }

      resetParticipantPassword(shareId, normalizeNickname(participant.nickname), participant.id, password)
      sendJson(response, 200, { ok: true })
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  if (childResource === 'participant-leave') {
    if (request.method !== 'POST') {
      sendJson(response, 405, { error: 'method not allowed' })
      return true
    }

    try {
      const body = await readJson(request)
      const accessKey = accessKeyFromRequest(request, url, body)
      const participantId = typeof body.participantId === 'string' ? body.participantId : ''
      const password = typeof body.password === 'string' ? body.password : ''
      if (!participantId || !validPassword(password)) {
        sendJson(response, 400, { error: 'participant and password required' })
        return true
      }

      const row = getGroupRow(shareId)
      if (!row) {
        sendJson(response, 404, { error: 'group not found' })
        return true
      }

      const state = parseState(row)
      const role = accessRoleFor(row, state, accessKey)
      if (!role) {
        sendJson(response, 403, { error: 'invalid access key' })
        return true
      }
      if (participantId === state.ownerParticipantId) {
        sendJson(response, 403, { error: 'owner cannot leave group' })
        return true
      }
      if (!activeParticipantExists(state, participantId)) {
        sendJson(response, 403, { error: 'invalid participant' })
        return true
      }
      const participant = state.participants.find((candidate) => candidate.id === participantId)
      const authRow = participant ? getParticipantAuth(shareId, normalizeNickname(participant.nickname)) : null
      if (!authRow || authRow.participant_id !== participantId || !verifyPassword(password, authRow)) {
        sendJson(response, 403, { error: 'invalid nickname password' })
        return true
      }

      const wasTreasurerParticipant = participantId === activeTreasurerParticipantId(state)
      const nextState = leaveParticipant(shareId, state, participantId)
      broadcastGroupUpdate(nextState)
      sendJson(response, 200, { state: stateForRole(nextState, wasTreasurerParticipant ? 'member' : role) })
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  if (childResource === 'notes') {
    try {
      const row = getGroupRow(shareId)
      if (!row) {
        sendJson(response, 404, { error: 'group not found' })
        return true
      }

      const state = parseState(row)
      const accessKey = accessKeyFromRequest(request, url)
      if (!accessRoleFor(row, state, accessKey)) {
        sendJson(response, 403, { error: 'invalid access key' })
        return true
      }

      if (request.method === 'GET') {
        const participantId = headerValue(request, 'x-wnm-participant-id') ?? url.searchParams.get('participantId') ?? ''
        if (!activeParticipantExists(state, participantId)) {
          sendJson(response, 403, { error: 'invalid participant' })
          return true
        }
        sendJson(response, 200, { notes: getMemberNotes(shareId, participantId) })
        return true
      }

      if (request.method === 'PUT') {
        const body = await readJson(request)
        const authorParticipantId = typeof body.authorParticipantId === 'string' ? body.authorParticipantId : ''
        const subjectParticipantId = typeof body.subjectParticipantId === 'string' ? body.subjectParticipantId : ''
        const note = typeof body.note === 'string' ? body.note : ''
        if (!activeParticipantExists(state, authorParticipantId) || !activeParticipantExists(state, subjectParticipantId)) {
          sendJson(response, 403, { error: 'invalid participant' })
          return true
        }
        upsertMemberNote(shareId, authorParticipantId, subjectParticipantId, note)
        sendJson(response, 200, { notes: getMemberNotes(shareId, authorParticipantId) })
        return true
      }
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }

    sendJson(response, 405, { error: 'method not allowed' })
    return true
  }

  if (request.method === 'GET') {
    const accessKey = accessKeyFromRequest(request, url)
    const row = getGroupRow(shareId)
    if (!row) {
      sendJson(response, 404, { error: 'group not found' })
      return true
    }
    const state = parseState(row)
    const role = accessRoleFor(row, state, accessKey)
    if (!role) {
      sendJson(response, 403, { error: 'invalid access key' })
      return true
    }
    sendJson(response, 200, { state: stateForRole(state, role) })
    return true
  }

  if (request.method === 'PUT') {
    try {
      const body = await readJson(request)
      const accessKey = typeof body.accessKey === 'string' ? body.accessKey : ''
      const actorParticipantId = typeof body.actorParticipantId === 'string' ? body.actorParticipantId : undefined
      const actorPassword = typeof body.actorPassword === 'string' ? body.actorPassword : ''
      const inputState = body.state

      const result = runTransaction(() => {
        const row = getGroupRow(shareId)
        let state = inputState
        const existingState = row ? parseState(row) : null
        const role = row
          ? accessRoleFor(row, existingState, accessKey)
          : accessKey === state?.ownerKey
            ? 'owner'
            : accessKey === state?.treasurerKey
              ? 'treasurer'
              : accessKey === state?.memberKey
                ? 'member'
                : null
        if (!role) {
          return { status: 403, body: { error: 'invalid access key' } }
        }
        state = normalizeState(
          row ?? { owner_key: state?.ownerKey, member_key: state?.memberKey, treasurer_key: state?.treasurerKey },
          state,
          row ? role : 'owner',
        )
        if (!validGroupState(state, shareId)) {
          return { status: 400, body: { error: 'invalid group state' } }
        }
        if (!participantNicknamesUnique(state)) {
          return { status: 400, body: { error: 'nickname already in use' } }
        }

        if (!row) {
          upsertGroup(state)
          return { status: 200, body: { state: stateForRole(state, role) }, broadcast: state }
        }

        const effectiveRole =
          role === 'member' && actorParticipantId === activeTreasurerParticipantId(existingState) ? 'treasurer' : role
        if (role === 'member' && actorParticipantId && !activeParticipantExists(existingState, actorParticipantId)) {
          return { status: 403, body: { error: 'removed participant cannot update group' } }
        }
        if (effectiveRole === 'treasurer') {
          const assignedTreasurerParticipantId = activeTreasurerParticipantId(existingState)
          if (!assignedTreasurerParticipantId || actorParticipantId !== assignedTreasurerParticipantId) {
            return { status: 403, body: { error: 'treasurer participant required' } }
          }
        }
        if (effectiveRole === 'member' && !memberUpdateAllowed(existingState, state)) {
          return { status: 403, body: { error: 'member access cannot update organizer fields' } }
        }
        if (effectiveRole === 'treasurer' && !treasurerUpdateAllowed(existingState, state)) {
          return { status: 403, body: { error: 'treasurer access cannot update owner fields' } }
        }
        const allowActorProfileUpdate = participantProfileChanged(existingState, state, actorParticipantId)
        if (
          allowActorProfileUpdate &&
          !participantPasswordValidForProfileChange(shareId, existingState, actorParticipantId, actorPassword)
        ) {
          return { status: 403, body: { error: 'invalid nickname password' } }
        }

        let nextState =
          effectiveRole === 'owner'
            ? mergeOwnerState(existingState, state, actorParticipantId)
            : effectiveRole === 'treasurer'
              ? mergeTreasurerState(existingState, state, actorParticipantId, allowActorProfileUpdate)
              : mergeMemberState(existingState, state, actorParticipantId, allowActorProfileUpdate)
        if (effectiveRole === 'owner') nextState = reconcileOwnerTreasurerAssignment(existingState, nextState)
        if (!participantNicknamesUnique(nextState)) {
          return { status: 400, body: { error: 'nickname already in use' } }
        }
        const removedParticipantIds = existingState.participants
          .filter((participant) => !nextState.participants.some((nextParticipant) => nextParticipant.id === participant.id))
          .map((participant) => participant.id)
        if (effectiveRole === 'owner') deleteParticipantPrivateData(shareId, removedParticipantIds)
        syncParticipantAuthNicknames(shareId, existingState, nextState)
        upsertGroup(nextState)
        return { status: 200, body: { state: stateForRole(nextState, role) }, broadcast: nextState }
      })

      if (result.broadcast) broadcastGroupUpdate(result.broadcast)
      sendJson(response, result.status, result.body)
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }

  sendJson(response, 405, { error: 'method not allowed' })
  return true
}

const server = createServer(async (request, response) => {
  if (request.url?.startsWith('/api/')) {
    await handleApi(request, response)
    return
  }

  if (!request.url || (request.method !== 'GET' && request.method !== 'HEAD')) {
    response.writeHead(405)
    response.end()
    return
  }

  const filePath = await pickFile(request.url)
  if (!filePath) {
    response.writeHead(404, {
      'Cache-Control': noStoreCacheHeader,
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'X-Served-By': 'we-never-meet-static',
    })
    response.end('Not found')
    return
  }

  try {
    const stats = await stat(filePath)
    const headers = {
      'Cache-Control': cacheHeader(filePath),
      'Content-Length': String(stats.size),
      'Content-Type': mimeTypes[extname(filePath)] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'X-Served-By': 'we-never-meet-static',
    }
    response.writeHead(200, headers)
    if (request.method === 'HEAD') {
      response.end()
      return
    }
    createReadStream(filePath).pipe(response)
  } catch {
    response.writeHead(404, {
      'Cache-Control': noStoreCacheHeader,
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'X-Served-By': 'we-never-meet-static',
    })
    response.end('Not found')
  }
})

function rejectUpgrade(socket, statusCode, message) {
  socket.write(`HTTP/1.1 ${statusCode} ${message}\r\nConnection: close\r\n\r\n`)
  socket.destroy()
}

function selectedWebSocketProtocol(request) {
  const value = request.headers['sec-websocket-protocol']
  if (typeof value !== 'string') return ''
  return value.split(',').map((protocol) => protocol.trim()).find(Boolean) ?? ''
}

server.on('upgrade', (request, socket) => {
  try {
    const url = new URL(request.url ?? '', 'http://localhost')
    const [, shareId] = url.pathname.match(/^\/api\/groups\/([^/]+)\/socket$/) ?? []
    if (!shareId) {
      rejectUpgrade(socket, 404, 'Not Found')
      return
    }

    const token = selectedWebSocketProtocol(request)
    const record = consumeStreamToken(token, shareId)
    if (!record) {
      rejectUpgrade(socket, 401, 'Unauthorized')
      return
    }

    const row = getGroupRow(shareId)
    if (!row) {
      rejectUpgrade(socket, 404, 'Not Found')
      return
    }
    const state = parseState(row)
    const role = accessRoleFor(row, state, record.accessKey)
    if (!role) {
      rejectUpgrade(socket, 403, 'Forbidden')
      return
    }
    const assignedTreasurerParticipantId = activeTreasurerParticipantId(state)
    if (role === 'treasurer' && assignedTreasurerParticipantId && record.participantId !== assignedTreasurerParticipantId) {
      rejectUpgrade(socket, 403, 'Forbidden')
      return
    }
    if (record.participantId && !activeParticipantExists(state, record.participantId)) {
      rejectUpgrade(socket, 403, 'Forbidden')
      return
    }

    const key = request.headers['sec-websocket-key']
    if (typeof key !== 'string') {
      rejectUpgrade(socket, 400, 'Bad Request')
      return
    }

    const accept = createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64')

    socket.write([
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      `Sec-WebSocket-Protocol: ${token}`,
      '\r\n',
    ].join('\r\n'))

    const stream = subscribeGroupSocket(shareId, socket, record.participantId, record.accessKey)
    if (!stream) return
    sendStreamEvent(stream, 'group', { state: stateForRole(state, role) })
  } catch {
    rejectUpgrade(socket, 400, 'Bad Request')
  }
})

server.listen(port, host, () => {
  console.log(`we-never-meet server listening on http://${host}:${port}`)
  console.log(`we-never-meet sqlite db: ${dbPath}`)
})
