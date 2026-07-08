import type { GroupState, MeetupRecord, Participant } from '../groupTypes'

export function sortMeetupsByRecentDate(meetups: MeetupRecord[]) {
  return meetups
    .map((meetup, index) => ({ meetup, index }))
    .sort((left, right) => {
      const leftDate = left.meetup.date || ''
      const rightDate = right.meetup.date || ''
      return rightDate.localeCompare(leftDate) || left.index - right.index
    })
    .map(({ meetup }) => meetup)
}

export function groupCodeLabel(shareId: string) {
  return shareId.startsWith('room-') ? shareId.slice(5) : shareId
}

export function normalizeNickname(nickname: string) {
  return nickname.trim().toLocaleLowerCase('ko-KR')
}

export function isActiveParticipant(participant: Participant) {
  return !participant.leftAt
}

export function activeTreasurerParticipant(group: GroupState) {
  return group.participants.find(
    (participant) => participant.id === group.treasurerParticipantId && isActiveParticipant(participant),
  )
}

export function participantLabel(participant?: Participant) {
  if (!participant) return '알 수 없음'
  if (isActiveParticipant(participant)) return participant.nickname
  return `${participant.nickname} (${participant.removalType === 'removed' ? '제외됨' : '탈퇴'})`
}
