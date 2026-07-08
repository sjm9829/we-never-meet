import type { GroupState } from '../groupTypes'

type StreamPayload = {
  event?: string
  state?: GroupState
}

const streamStaleMs = 60_000

async function assertOkResponse(response: Response) {
  if (!response.ok) throw new Error(await response.text())
}

async function createRemoteStreamToken(shareId: string, accessKey: string, participantId: string): Promise<string> {
  const response = await fetch(`/api/groups/${encodeURIComponent(shareId)}/stream-token`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'X-WNM-Access-Key': accessKey,
      'X-WNM-Participant-Id': participantId,
    },
  })
  await assertOkResponse(response)

  const data = (await response.json()) as { token?: string }
  if (!data.token) throw new Error('invalid stream token response')
  return data.token
}

function groupSocketUrl(shareId: string) {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/api/groups/${encodeURIComponent(shareId)}/socket`
}

export function subscribeRemoteGroup(
  shareId: string,
  accessKey: string,
  participantId: string,
  onGroup: (group: GroupState) => void,
  onError: (error: unknown) => void,
  onConnectionChange?: (connected: boolean) => void,
) {
  let closed = false
  let reconnectTimer: number | undefined
  let staleTimer: number | undefined
  let reconnectDelayMs = 1000
  let socket: WebSocket | undefined

  async function connect() {
    try {
      const token = await createRemoteStreamToken(shareId, accessKey, participantId)
      if (closed) return

      socket = new WebSocket(groupSocketUrl(shareId), token)
      socket.addEventListener('open', () => {
        reconnectDelayMs = 1000
        armStaleTimer()
        onConnectionChange?.(true)
      })
      socket.addEventListener('message', (event) => {
        armStaleTimer()
        const payload = parseSocketEvent(event.data)
        if (payload.event === 'invalidated' || payload.event === 'removed') {
          closed = true
          onConnectionChange?.(false)
          onError(new Error(payload.event))
          socket?.close()
          return
        }
        if (payload.state) onGroup(payload.state)
      })
      socket.addEventListener('error', () => {
        if (!closed) {
          onError(new Error('group stream socket error'))
          socket?.close()
        }
      })
      socket.addEventListener('close', () => {
        clearStaleTimer()
        onConnectionChange?.(false)
        if (!closed) scheduleReconnect()
      })
    } catch (error) {
      if (!closed) {
        onError(error)
        scheduleReconnect()
      }
    }
  }

  void connect()

  return () => {
    closed = true
    if (reconnectTimer) window.clearTimeout(reconnectTimer)
    clearStaleTimer()
    socket?.close()
  }

  function armStaleTimer() {
    clearStaleTimer()
    staleTimer = window.setTimeout(() => {
      if (closed) return
      socket?.close()
    }, streamStaleMs)
  }

  function clearStaleTimer() {
    if (!staleTimer) return
    window.clearTimeout(staleTimer)
    staleTimer = undefined
  }

  function scheduleReconnect() {
    if (closed || reconnectTimer) return
    reconnectTimer = window.setTimeout(() => {
      reconnectTimer = undefined
      void connect()
    }, reconnectDelayMs)
    reconnectDelayMs = Math.min(reconnectDelayMs * 2, 10000)
  }
}

function parseSocketEvent(data: unknown): StreamPayload {
  if (typeof data !== 'string' || !data) return {}
  try {
    return JSON.parse(data) as StreamPayload
  } catch {
    return {}
  }
}
