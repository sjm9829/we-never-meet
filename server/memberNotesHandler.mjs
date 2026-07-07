import { accessKeyFromRequest, headerValue, readJson, sendJson } from './httpUtils.mjs'
import { accessRoleFor, activeParticipantExists, parseState } from './groupState.mjs'

export function createMemberNotesHandler({
  getGroupRow,
  getMemberNotes,
  upsertMemberNote,
}) {
  return async function handleMemberNotes(request, response, url, shareId) {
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
}
