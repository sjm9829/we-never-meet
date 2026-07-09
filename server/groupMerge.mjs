import { randomBytes } from 'node:crypto'
import {
  activeParticipantExists,
  activeParticipants,
  activeTreasurerParticipantId,
  normalizeDueTargets,
  sameJson,
} from './groupState.mjs'

export function rotateTreasurerKey() {
  return `treasurer-${randomBytes(16).toString('hex')}`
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

export function mergeMemberState(existingState, nextState, actorParticipantId, allowActorProfileUpdate = false) {
  return {
    ...existingState,
    month: existingState.month,
    participants: mergeParticipants(existingState.participants, nextState.participants, actorParticipantId, allowActorProfileUpdate),
    availability: mergeMemberAvailability(existingState.availability, nextState.availability, actorParticipantId),
  }
}

export function mergeTreasurerState(existingState, nextState, actorParticipantId, allowActorProfileUpdate = false) {
  return {
    ...existingState,
    month: existingState.month,
    meetups: nextState.meetups,
    participants: mergeParticipants(existingState.participants, nextState.participants, actorParticipantId, allowActorProfileUpdate),
    dues: nextState.dues,
    incomes: nextState.incomes,
    dueTargets: normalizeDueTargets(nextState.dueTargets, nextState.participants),
    expenses: nextState.expenses,
    specialDays: nextState.specialDays,
    availability: actorParticipantId
      ? mergeMemberAvailability(existingState.availability, nextState.availability, actorParticipantId)
      : dedupeAvailability([...existingState.availability, ...nextState.availability]),
  }
}

export function mergeOwnerState(existingState, nextState, actorParticipantId) {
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

export function memberUpdateAllowed(existingState, nextState) {
  return (
    sameJson(nextState.shareId, existingState.shareId) &&
    sameJson(nextState.ownerKey, existingState.ownerKey) &&
    sameJson(nextState.ownerParticipantId, existingState.ownerParticipantId) &&
    sameJson(nextState.memberKey, existingState.memberKey) &&
    sameJson(nextState.treasurerKey, existingState.treasurerKey) &&
    sameJson(nextState.treasurerParticipantId, existingState.treasurerParticipantId) &&
    sameJson(nextState.settings, existingState.settings) &&
    sameJson(nextState.paymentGuide, existingState.paymentGuide) &&
    sameJson(nextState.name, existingState.name) &&
    sameJson(nextState.blockedNicknameKeys, existingState.blockedNicknameKeys) &&
    sameJson(nextState.meetups, existingState.meetups) &&
    sameJson(nextState.dues, existingState.dues) &&
    sameJson(nextState.expenses, existingState.expenses) &&
    sameJson(nextState.specialDays, existingState.specialDays)
  )
}

export function treasurerUpdateAllowed(existingState, nextState) {
  return (
    sameJson(nextState.shareId, existingState.shareId) &&
    sameJson(nextState.ownerKey, existingState.ownerKey) &&
    sameJson(nextState.ownerParticipantId, existingState.ownerParticipantId) &&
    sameJson(nextState.memberKey, existingState.memberKey) &&
    sameJson(nextState.treasurerKey, existingState.treasurerKey) &&
    sameJson(nextState.treasurerParticipantId, existingState.treasurerParticipantId) &&
    sameJson(nextState.settings, existingState.settings) &&
    sameJson(nextState.paymentGuide, existingState.paymentGuide) &&
    sameJson(nextState.name, existingState.name) &&
    sameJson(nextState.blockedNicknameKeys, existingState.blockedNicknameKeys)
  )
}

export function reconcileOwnerTreasurerAssignment(existingState, nextState) {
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
