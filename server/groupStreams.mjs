import { randomBytes } from 'node:crypto'

const sseKeepAliveMs = 25_000
const webSocketKeepAliveMs = 25_000
const streamTokenTtlMs = 60_000
const maxStreamTokens = 1000
const maxGroupStreams = 100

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

export function sendStreamEvent(stream, event, data) {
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

export function createGroupStreamHub({
  accessRoleFor,
  activeParticipantExists,
  stateForRole,
  rowFromState,
}) {
  const groupStreams = new Map()
  const streamTokens = new Map()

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

  return {
    broadcastGroupUpdate,
    consumeStreamToken,
    createStreamToken,
    subscribeGroupSocket,
    subscribeGroupStream,
  }
}
