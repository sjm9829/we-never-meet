import { useEffect } from 'react'
import type { GroupState, SessionState } from '../groupTypes'
import type { SyncStatus } from '../appState'
import {
  disconnectedSyncFallbackMs,
  parseGroupRoute,
  routeToHash,
  withDefaultGroupFields,
} from '../appState'
import { saveGroup } from '../services/localPersistence'
import { isRemotePersistenceEnabled, loadRemoteGroup, subscribeRemoteGroup } from '../services/groupPersistence'

interface UseRemoteGroupSubscriptionProps {
  participantId: string | undefined
  groupShareId: string
  groupOwnerKey: string
  groupTreasurerKey: string
  groupMemberKey: string
  sessionRole: SessionState['role']
  sessionView: SessionState['view']
  sessionLedgerTab: SessionState['ledgerTab']
  isSyncLoading: boolean
  setSyncStatus: (status: SyncStatus) => void
  setGroup: (group: GroupState) => void
  setGroupNameDraft: (name: string) => void
}

export function useRemoteGroupSubscription({
  participantId,
  groupShareId,
  groupOwnerKey,
  groupTreasurerKey,
  groupMemberKey,
  sessionRole,
  sessionView,
  sessionLedgerTab,
  isSyncLoading,
  setSyncStatus,
  setGroup,
  setGroupNameDraft,
}: UseRemoteGroupSubscriptionProps) {
  useEffect(() => {
    if (!participantId) return
    const route = parseGroupRoute()
    if (!isRemotePersistenceEnabled() || route?.shareId !== groupShareId || isSyncLoading) return

    let cancelled = false
    const accessKey =
      sessionRole === 'owner' ? groupOwnerKey : sessionRole === 'treasurer' ? groupTreasurerKey : groupMemberKey
    let streamConnected = false
    const syncSession = {
      shareId: groupShareId,
      role: sessionRole,
      participantId,
      view: sessionView,
      ledgerTab: sessionLedgerTab,
    }
    const routeStillMatches = () => parseGroupRoute()?.shareId === groupShareId
    const applyRemoteGroup = (remoteGroup: GroupState) => {
      if (cancelled || !routeStillMatches()) return
      const nextGroup = withDefaultGroupFields(remoteGroup)
      saveGroup(nextGroup)
      setGroup(nextGroup)
      setGroupNameDraft(nextGroup.name)
      window.history.replaceState(null, '', routeToHash(nextGroup, syncSession))
      setSyncStatus('synced')
    }

    const unsubscribe = subscribeRemoteGroup(
      groupShareId,
      accessKey,
      participantId,
      applyRemoteGroup,
      (error) => {
        console.error(error)
        if (String(error).includes('invalidated') || String(error).includes('removed')) setSyncStatus('error')
      },
      (connected) => {
        streamConnected = connected
      },
    )

    const fallbackIntervalId = window.setInterval(() => {
      if (streamConnected) return
      if (!routeStillMatches()) return

      void loadRemoteGroup(groupShareId, accessKey)
        .then((remoteGroup) => {
          if (cancelled || !remoteGroup) return
          applyRemoteGroup(remoteGroup)
        })
        .catch((error) => {
          console.error(error)
          if (!cancelled) setSyncStatus('error')
        })
    }, disconnectedSyncFallbackMs)

    return () => {
      cancelled = true
      unsubscribe()
      window.clearInterval(fallbackIntervalId)
    }
  }, [
    groupMemberKey,
    groupOwnerKey,
    groupShareId,
    groupTreasurerKey,
    isSyncLoading,
    participantId,
    sessionLedgerTab,
    sessionRole,
    sessionView,
    setGroup,
    setGroupNameDraft,
    setSyncStatus,
  ])
}
