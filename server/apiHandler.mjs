export function createApiHandler(deps) {
  const {
    accessKeyFromRequest,
    accessRoleFor,
    activeParticipantExists,
    activeTreasurerParticipantId,
    broadcastGroupUpdate,
    createStreamToken,
    deleteParticipantPrivateData,
    getGroupRow,
    handleMemberNotes,
    handleOwnerLink,
    handleOwnerLogin,
    handleOwnerTransfer,
    handleParticipantEntry,
    handleParticipantLeave,
    handleParticipantPassword,
    headerValue,
    memberUpdateAllowed,
    mergeMemberState,
    mergeOwnerState,
    mergeTreasurerState,
    normalizeState,
    parseState,
    participantNicknamesUnique,
    participantPasswordValidForProfileChange,
    participantProfileChanged,
    readJson,
    reconcileOwnerTreasurerAssignment,
    runTransaction,
    sendJson,
    sendStreamEvent,
    stateForRole,
    subscribeGroupStream,
    syncParticipantAuthNicknames,
    treasurerUpdateAllowed,
    upsertGroup,
    validGroupState,
  } = deps

  return async function handleApi(request, response) {
    const url = new URL(request.url, 'http://localhost')
    if (url.pathname === '/api/owner-login' || url.pathname === '/api/owner-recovery') {
      return handleOwnerLogin(request, response)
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
      return handleOwnerLink(request, response, url, shareId)
    }

    if (childResource === 'owner-transfer') {
      return handleOwnerTransfer(request, response, url, shareId)
    }

    if (childResource === 'participants') {
      return handleParticipantEntry(request, response, url, shareId)
    }

    if (childResource === 'participant-password') {
      return handleParticipantPassword(request, response, url, shareId)
    }

    if (childResource === 'participant-leave') {
      return handleParticipantLeave(request, response, url, shareId)
    }

    if (childResource === 'notes') {
      return handleMemberNotes(request, response, url, shareId)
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
        const result = runTransaction(() => processGroupPut(deps, shareId, body))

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
}

function processGroupPut(deps, shareId, body) {
  const {
    accessRoleFor,
    activeParticipantExists,
    activeTreasurerParticipantId,
    deleteParticipantPrivateData,
    getGroupRow,
    memberUpdateAllowed,
    mergeMemberState,
    mergeOwnerState,
    mergeTreasurerState,
    normalizeState,
    parseState,
    participantNicknamesUnique,
    participantPasswordValidForProfileChange,
    participantProfileChanged,
    reconcileOwnerTreasurerAssignment,
    stateForRole,
    syncParticipantAuthNicknames,
    treasurerUpdateAllowed,
    upsertGroup,
    validGroupState,
  } = deps
  const accessKey = typeof body.accessKey === 'string' ? body.accessKey : ''
  const actorParticipantId = typeof body.actorParticipantId === 'string' ? body.actorParticipantId : undefined
  const actorPassword = typeof body.actorPassword === 'string' ? body.actorPassword : ''
  let state = body.state
  const row = getGroupRow(shareId)
  const existingState = row ? parseState(row) : null
  const role = row ? accessRoleFor(row, existingState, accessKey) : roleFromNewStateAccessKey(state, accessKey)
  if (!role) return { status: 403, body: { error: 'invalid access key' } }

  state = normalizeState(
    row ?? { owner_key: state?.ownerKey, member_key: state?.memberKey, treasurer_key: state?.treasurerKey },
    state,
    row ? role : 'owner',
  )
  if (!validGroupState(state, shareId)) return { status: 400, body: { error: 'invalid group state' } }
  if (!participantNicknamesUnique(state)) return { status: 400, body: { error: 'nickname already in use' } }

  if (!row) {
    upsertGroup(state)
    return { status: 200, body: { state: stateForRole(state, role) }, broadcast: state }
  }

  const effectiveRole = role === 'member' && actorParticipantId === activeTreasurerParticipantId(existingState) ? 'treasurer' : role
  const roleError = validateExistingGroupUpdateRole({
    activeParticipantExists,
    activeTreasurerParticipantId,
    actorParticipantId,
    effectiveRole,
    existingState,
    memberUpdateAllowed,
    role,
    state,
    treasurerUpdateAllowed,
  })
  if (roleError) return roleError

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
  if (!participantNicknamesUnique(nextState)) return { status: 400, body: { error: 'nickname already in use' } }

  const removedParticipantIds = existingState.participants
    .filter((participant) => !nextState.participants.some((nextParticipant) => nextParticipant.id === participant.id))
    .map((participant) => participant.id)
  if (effectiveRole === 'owner') deleteParticipantPrivateData(shareId, removedParticipantIds)
  syncParticipantAuthNicknames(shareId, existingState, nextState)
  upsertGroup(nextState)
  return { status: 200, body: { state: stateForRole(nextState, role) }, broadcast: nextState }
}

function roleFromNewStateAccessKey(state, accessKey) {
  if (accessKey === state?.ownerKey) return 'owner'
  if (accessKey === state?.treasurerKey) return 'treasurer'
  if (accessKey === state?.memberKey) return 'member'
  return null
}

function validateExistingGroupUpdateRole({
  activeParticipantExists,
  activeTreasurerParticipantId,
  actorParticipantId,
  effectiveRole,
  existingState,
  memberUpdateAllowed,
  role,
  state,
  treasurerUpdateAllowed,
}) {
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
  return null
}
