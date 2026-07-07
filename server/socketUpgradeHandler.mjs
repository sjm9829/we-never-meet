import { createHash } from 'node:crypto'

export function createSocketUpgradeHandler({
  consumeStreamToken,
  getGroupRow,
  parseState,
  accessRoleFor,
  activeTreasurerParticipantId,
  activeParticipantExists,
  subscribeGroupSocket,
  sendStreamEvent,
  stateForRole,
}) {
  function rejectUpgrade(socket, statusCode, message) {
    socket.write(`HTTP/1.1 ${statusCode} ${message}\r\nConnection: close\r\n\r\n`)
    socket.destroy()
  }

  function selectedWebSocketProtocol(request) {
    const value = request.headers['sec-websocket-protocol']
    if (typeof value !== 'string') return ''
    return value.split(',').map((protocol) => protocol.trim()).find(Boolean) ?? ''
  }

  return (request, socket) => {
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
  }
}
