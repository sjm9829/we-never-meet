import { useCallback, type MutableRefObject, type Dispatch, type SetStateAction } from 'react'
import {
  accessKeyFor,
  isRemotePersistenceEnabled,
  saveRemoteGroup,
} from '../services/groupPersistence'
import {
  routeToHash,
  withDefaultGroupFields,
} from '../appState'
import { saveGroup } from '../services/localPersistence'
import type { GroupState, SessionState } from '../groupTypes'

export function useGroupPersistenceActions(
  session: SessionState,
  participantId: string | undefined,
  saveSequenceRef: MutableRefObject<number>,
  setGroup: Dispatch<SetStateAction<GroupState>>,
  setGroupNameDraft: Dispatch<SetStateAction<string>>,
  setSyncStatus: Dispatch<SetStateAction<'local' | 'loading' | 'synced' | 'syncing' | 'error'>>,
) {
  const persist = useCallback(
    (next: GroupState, actorParticipantId?: string) => {
      setGroup(next)
      saveGroup(next)
      if (!isRemotePersistenceEnabled()) return

      const saveSequence = saveSequenceRef.current + 1
      saveSequenceRef.current = saveSequence
      setSyncStatus('syncing')
      void saveRemoteGroup(next, accessKeyFor(next, session.role), actorParticipantId ?? participantId)
        .then((savedGroup) => {
          if (saveSequence !== saveSequenceRef.current) return
          const remoteGroup = withDefaultGroupFields(savedGroup)
          saveGroup(remoteGroup)
          setGroup(remoteGroup)
          setGroupNameDraft(remoteGroup.name)
          window.history.replaceState(null, '', routeToHash(remoteGroup, session))
          setSyncStatus('synced')
        })
        .catch((error) => {
          if (saveSequence !== saveSequenceRef.current) return
          console.error(error)
          setSyncStatus('error')
        })
    },
    [session, participantId, saveSequenceRef, setGroup, setGroupNameDraft, setSyncStatus],
  )

  return { persist }
}
