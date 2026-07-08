import { useCallback, useEffect, useState } from 'react'
import { parseGroupRoute, type SyncStatus } from '../appState'
import { accessKeyFor, isRemotePersistenceEnabled, loadRemoteMemberNotes, saveRemoteMemberNote } from '../services/groupPersistence'
import type { GroupState, MemberNote, SessionState } from '../groupTypes'

export function useMemberNotes(
  group: GroupState,
  sessionRole: SessionState['role'],
  participantId: string | undefined,
  setSyncStatus: (status: SyncStatus) => void,
) {
  const [memberNotes, setMemberNotes] = useState<MemberNote[]>([])
  const [memberNoteDrafts, setMemberNoteDrafts] = useState<Record<string, string>>({})

  const groupShareId = group.shareId
  const groupOwnerKey = group.ownerKey
  const groupMemberKey = group.memberKey
  const groupTreasurerKey = group.treasurerKey

  useEffect(() => {
    if (!participantId || !isRemotePersistenceEnabled()) return

    let cancelled = false
    const accessKey =
      sessionRole === 'owner' ? groupOwnerKey : sessionRole === 'treasurer' ? groupTreasurerKey : groupMemberKey
    void loadRemoteMemberNotes(groupShareId, accessKey, participantId)
      .then((notes) => {
        if (cancelled || parseGroupRoute()?.shareId !== groupShareId) return
        setMemberNotes(notes)
        setMemberNoteDrafts(Object.fromEntries(notes.map((note) => [note.subjectParticipantId, note.note])))
      })
      .catch((error) => {
        console.error(error)
      })

    return () => {
      cancelled = true
    }
  }, [groupMemberKey, groupOwnerKey, groupShareId, groupTreasurerKey, participantId, sessionRole])

  function changeMemberNoteDraft(subjectParticipantId: string, note: string) {
    setMemberNoteDrafts((drafts) => ({ ...drafts, [subjectParticipantId]: note }))
  }

  function saveMemberNote(subjectParticipantId: string) {
    if (!participantId) return
    const note = memberNoteDrafts[subjectParticipantId] ?? ''
    const savedNote = memberNotes.find((memberNote) => memberNote.subjectParticipantId === subjectParticipantId)?.note ?? ''
    if (note === savedNote) return
    void saveRemoteMemberNote(groupShareId, accessKeyFor(group, sessionRole), participantId, subjectParticipantId, note)
      .then((notes) => {
        if (parseGroupRoute()?.shareId !== groupShareId) return
        setMemberNotes(notes)
        setMemberNoteDrafts(Object.fromEntries(notes.map((memberNote) => [memberNote.subjectParticipantId, memberNote.note])))
      })
      .catch((error) => {
        console.error(error)
        setSyncStatus('error')
      })
  }

  const resetMemberNotes = useCallback(() => {
    setMemberNotes([])
    setMemberNoteDrafts({})
  }, [])

  return {
    changeMemberNoteDraft,
    memberNoteDrafts,
    memberNotes,
    resetMemberNotes,
    saveMemberNote,
  }
}
