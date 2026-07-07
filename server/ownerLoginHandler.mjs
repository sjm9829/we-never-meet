import {
  clearOwnerLoginAttempt,
  normalizeNickname,
  ownerLoginAttemptKey,
  ownerLoginLimited,
  recordOwnerLoginFailure,
  validPassword,
  verifyPassword,
} from './authUtils.mjs'
import { readJson, sendJson } from './httpUtils.mjs'
import { normalizeGroupCode, parseState, stateForRole } from './groupState.mjs'

export function createOwnerLoginHandler({ getGroupRow, getParticipantAuth }) {
  return async function handleOwnerLogin(request, response) {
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

      clearOwnerLoginAttempt(attemptKey)
      sendJson(response, 200, { state: stateForRole(state, 'owner'), participantId: state.ownerParticipantId })
      return true
    } catch (error) {
      sendJson(response, 400, { error: error.message })
      return true
    }
  }
}
