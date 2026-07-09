import type { GroupState, MemberNote, Role } from '../groupTypes'

async function assertOkResponse(response: Response) {
  if (!response.ok) throw new Error(await response.text())
}

export function isRemotePersistenceEnabled() {
  return true
}

export function accessKeyFor(group: GroupState, role: Role) {
  if (role === 'owner') return group.ownerKey
  if (role === 'treasurer') return group.treasurerKey
  return group.memberKey
}

export async function loadRemoteGroup(shareId: string, accessKey: string): Promise<GroupState | null> {
  const response = await fetch(`/api/groups/${encodeURIComponent(shareId)}`, {
    headers: {
      Accept: 'application/json',
      'X-WNM-Access-Key': accessKey,
    },
  })
  if (response.status === 404) return null
  await assertOkResponse(response)

  const data = (await response.json()) as { state?: GroupState }
  return data.state ?? null
}

export async function saveRemoteGroup(
  group: GroupState,
  accessKey: string,
  actorParticipantId?: string,
  actorPassword?: string,
): Promise<GroupState> {
  const response = await fetch(`/api/groups/${encodeURIComponent(group.shareId)}`, {
    method: 'PUT',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ accessKey, actorParticipantId, actorPassword, state: group }),
  })
  await assertOkResponse(response)

  const data = (await response.json()) as { state?: GroupState }
  return data.state ?? group
}

export async function rotateRemoteOwnerLink(group: GroupState, accessKey: string): Promise<GroupState> {
  const response = await fetch(`/api/groups/${encodeURIComponent(group.shareId)}/owner-link`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'X-WNM-Access-Key': accessKey,
    },
  })
  await assertOkResponse(response)

  const data = (await response.json()) as { state?: GroupState }
  if (!data.state) throw new Error('invalid owner link response')
  return data.state
}

export async function loginRemoteOwner(
  groupCode: string,
  nickname: string,
  password: string,
): Promise<{ state: GroupState; participantId: string }> {
  const response = await fetch('/api/owner-login', {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ groupCode, nickname, password }),
  })
  await assertOkResponse(response)

  const data = (await response.json()) as { state?: GroupState; participantId?: string }
  if (!data.state || !data.participantId) throw new Error('invalid owner login response')
  return { state: data.state, participantId: data.participantId }
}

export async function enterRemoteParticipant(
  shareId: string,
  accessKey: string,
  nickname: string,
  password: string,
): Promise<{ state: GroupState; participantId: string }> {
  const response = await fetch(`/api/groups/${encodeURIComponent(shareId)}/participants`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-WNM-Access-Key': accessKey,
    },
    body: JSON.stringify({ nickname, password }),
  })
  await assertOkResponse(response)

  const data = (await response.json()) as { state?: GroupState; participantId?: string }
  if (!data.state || !data.participantId) throw new Error('invalid participant response')
  return { state: data.state, participantId: data.participantId }
}

export async function resetRemoteParticipantPassword(
  shareId: string,
  accessKey: string,
  participantId: string,
  password: string,
): Promise<void> {
  const response = await fetch(`/api/groups/${encodeURIComponent(shareId)}/participant-password`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-WNM-Access-Key': accessKey,
    },
    body: JSON.stringify({ participantId, password }),
  })
  await assertOkResponse(response)
}

export async function transferRemoteOwner(
  shareId: string,
  accessKey: string,
  targetParticipantId: string,
): Promise<GroupState> {
  const response = await fetch(`/api/groups/${encodeURIComponent(shareId)}/owner-transfer`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-WNM-Access-Key': accessKey,
    },
    body: JSON.stringify({ targetParticipantId }),
  })
  await assertOkResponse(response)

  const data = (await response.json()) as { state?: GroupState }
  if (!data.state) throw new Error('invalid owner transfer response')
  return data.state
}

export async function leaveRemoteGroup(
  shareId: string,
  accessKey: string,
  participantId: string,
  password: string,
): Promise<GroupState> {
  const response = await fetch(`/api/groups/${encodeURIComponent(shareId)}/participant-leave`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-WNM-Access-Key': accessKey,
    },
    body: JSON.stringify({ participantId, password }),
  })
  await assertOkResponse(response)

  const data = (await response.json()) as { state?: GroupState }
  if (!data.state) throw new Error('invalid participant leave response')
  return data.state
}

export async function loadRemoteMemberNotes(
  shareId: string,
  accessKey: string,
  participantId: string,
): Promise<MemberNote[]> {
  const response = await fetch(`/api/groups/${encodeURIComponent(shareId)}/notes`, {
    headers: {
      Accept: 'application/json',
      'X-WNM-Access-Key': accessKey,
      'X-WNM-Participant-Id': participantId,
    },
  })
  await assertOkResponse(response)

  const data = (await response.json()) as { notes?: MemberNote[] }
  return data.notes ?? []
}

export async function saveRemoteMemberNote(
  shareId: string,
  accessKey: string,
  authorParticipantId: string,
  subjectParticipantId: string,
  note: string,
): Promise<MemberNote[]> {
  const response = await fetch(`/api/groups/${encodeURIComponent(shareId)}/notes`, {
    method: 'PUT',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-WNM-Access-Key': accessKey,
    },
    body: JSON.stringify({ authorParticipantId, subjectParticipantId, note }),
  })
  await assertOkResponse(response)

  const data = (await response.json()) as { notes?: MemberNote[] }
  return data.notes ?? []
}

export function participantPasswordErrorLabel(error: unknown) {
  const message = error instanceof Error ? error.message : String(error)
  if (message.includes('owner access required')) return '모임장 권한을 다시 확인해주세요.'
  if (message.includes('nickname already in use')) return '이미 사용 중인 닉네임입니다.'
  if (message.includes('invalid nickname password')) return '닉네임 비밀번호가 맞지 않습니다.'
  if (message.includes('owner credentials invalid')) return '모임 코드, 닉네임, 비밀번호를 확인해주세요.'
  if (message.includes('too many owner login attempts')) return '시도가 많습니다. 잠시 뒤 다시 시도해주세요.'
  if (message.includes('participant removed')) return '모임장에서 제외된 닉네임입니다.'
  if (message.includes('treasurer already assigned')) return '이미 총무가 지정되어 있습니다. 모임장에게 총무 지정을 요청해주세요.'
  if (message.includes('treasurer participant required')) return '총무 입장 정보를 다시 확인해주세요.'
  if (message.includes('new owner participant required')) return '넘겨받을 멤버를 선택해주세요.'
  if (message.includes('new owner participant invalid')) return '넘겨받을 멤버를 확인해주세요.'
  if (message.includes('nickname and password required')) return '닉네임과 4자 이상 비밀번호가 필요합니다.'
  return '입장 정보를 확인하지 못했습니다.'
}
