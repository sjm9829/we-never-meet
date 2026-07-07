import { randomBytes } from 'node:crypto'
import { normalizeNickname, validPassword, verifyPassword } from './authUtils.mjs'
import { activeParticipants, activeTreasurerParticipantId, participantIsActive } from './groupState.mjs'
import { rotateTreasurerKey } from './groupMerge.mjs'

export function createGroupParticipantActions({
  deleteParticipantPrivateData,
  getParticipantAuth,
  runTransaction,
  upsertGroup,
}) {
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
    return runTransaction(() => {
      deleteParticipantPrivateData(shareId, [participantId])
      upsertGroup(nextState)
      return nextState
    })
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

  return {
    leaveParticipant,
    participantNicknamesUnique,
    participantPasswordValidForProfileChange,
    participantProfileChanged,
    transferOwner,
  }
}
