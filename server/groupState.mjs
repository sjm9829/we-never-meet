function normalizeDueTargetAmount(value) {
  const amount = Number(value ?? 0)
  if (!Number.isFinite(amount) || amount < 0) return 0
  return Math.round(amount)
}

export function normalizeDueTargets(targets, participants) {
  const participantIds = new Set((Array.isArray(participants) ? participants : []).map((participant) => participant.id))
  const seen = new Set()
  return (Array.isArray(targets) ? targets : []).flatMap((target) => {
    if (!participantIds.has(target?.participantId) || seen.has(target.participantId)) return []
    seen.add(target.participantId)
    return [{ participantId: target.participantId, monthlyAmount: normalizeDueTargetAmount(target.monthlyAmount) }]
  })
}

export function defaultSettings() {
  return {
    canTreasurerCopyMemberLink: true,
    canMembersCopyMemberLink: true,
  }
}

export function normalizePaymentGuide(paymentGuide) {
  return {
    bankName: String(paymentGuide?.bankName ?? '').trim(),
    accountNumber: String(paymentGuide?.accountNumber ?? '').trim(),
    accountHolder: String(paymentGuide?.accountHolder ?? '').trim(),
    memo: String(paymentGuide?.memo ?? '').trim(),
  }
}

export function normalizeGroupCode(groupCode) {
  const trimmed = String(groupCode ?? '').trim()
  if (!trimmed) return ''
  return trimmed.startsWith('room-') || trimmed === 'sample-group' ? trimmed : `room-${trimmed}`
}

export function parseState(row) {
  return normalizeState(row, JSON.parse(row.state))
}

export function normalizeState(row, state, role = 'owner') {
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
    paymentGuide: normalizePaymentGuide(state.paymentGuide),
    blockedNicknameKeys: Array.isArray(state.blockedNicknameKeys) ? state.blockedNicknameKeys : [],
    incomes: Array.isArray(state.incomes) ? state.incomes : [],
    dueTargets: normalizeDueTargets(state.dueTargets, state.participants ?? []),
    treasurerParticipantId,
  }
}

export function validGroupState(state, shareId) {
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
    state.paymentGuide &&
    typeof state.paymentGuide === 'object' &&
    typeof state.paymentGuide.bankName === 'string' &&
    typeof state.paymentGuide.accountNumber === 'string' &&
    typeof state.paymentGuide.accountHolder === 'string' &&
    typeof state.paymentGuide.memo === 'string' &&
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

export function accessRoleFor(row, state, accessKey) {
  if (accessKey === row.owner_key || accessKey === state.ownerKey) return 'owner'
  if (activeTreasurerParticipantId(state) && (accessKey === row.treasurer_key || accessKey === state.treasurerKey)) return 'treasurer'
  if (accessKey === row.member_key || accessKey === state.memberKey) return 'member'
  return null
}

export function stateForRole(state, role) {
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

export function sameJson(left, right) {
  return JSON.stringify(left ?? null) === JSON.stringify(right ?? null)
}

export function activeParticipants(participants) {
  return participants.filter((participant) => !participant?.leftAt)
}

export function participantIsActive(participant) {
  return Boolean(participant && !participant.leftAt)
}

export function participantExists(state, participantId) {
  return state.participants.some((participant) => participant.id === participantId)
}

export function activeParticipantExists(state, participantId) {
  return state.participants.some((participant) => participant.id === participantId && participantIsActive(participant))
}

export function activeTreasurerParticipantId(state) {
  const treasurerParticipantId = state.treasurerParticipantId
  return treasurerParticipantId && activeParticipantExists(state, treasurerParticipantId) ? treasurerParticipantId : undefined
}
