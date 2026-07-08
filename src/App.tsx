import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import './App.css'
import {
  accessKeyFor,
  isRemotePersistenceEnabled,
  loadRemoteGroup,
  saveRemoteGroup,
} from './services/groupPersistence'
import {
  assetRefreshToken,
  buildGroupUrl,
  isGroupRoute,
  isInviteRoute,
  parseGroupRoute,
  roleLabel,
  routeAccessKey,
  withDefaultGroupFields,
  type SyncStatus,
} from './appState'
import { buildCalendarCells, shiftMonth } from './lib/calendarUtils'
import {
  hasSeenOwnerAccessNotice,
  loadInitialGroup,
  loadRouteSession,
  markOwnerAccessNoticeSeen,
  ownerAccessNoticeKey,
  saveGroup,
} from './services/localPersistence'
import type { SessionState } from './groupTypes'
import HomeScreen from './views/HomeScreen'
import ScheduleView from './views/ScheduleView'
import ManageView from './views/ManageView'
import LedgerView from './views/LedgerView'
import type { MobileScheduleTool } from './types/ui'
import { useHashRouteVersion } from './hooks/useHashRouteVersion'
import { useRemoteGroupSubscription } from './hooks/useRemoteGroupSubscription'
import { useGroupPersistenceActions } from './hooks/useGroupPersistenceActions'
import { useMemberNotes } from './hooks/useMemberNotes'
import { useHomeDraft } from './hooks/useHomeDraft'
import { useOwnerLoginDraft } from './hooks/useOwnerLoginDraft'
import { useLedgerActions } from './hooks/useLedgerActions'
import { useOwnerManagementActions, type PendingConfirmation } from './hooks/useOwnerManagementActions'
import { useAppNavigation } from './hooks/useAppNavigation'
import { useProfileActions } from './hooks/useProfileActions'
import { useAvailabilityActions } from './hooks/useAvailabilityActions'
import { useSpecialDaysActions } from './hooks/useSpecialDaysActions'
import { useGroupEntryActions } from './hooks/useGroupEntryActions'
import {
  activeTreasurerParticipant,
  groupCodeLabel,
  isActiveParticipant,
} from './lib/participantUtils'
import {
  ConfirmActionDialog,
  InvalidInviteScreen,
  LeaveHomeConfirmDialog,
  LoadingInviteScreen,
  OwnerAccessNotice,
  ParticipantEntryScreen,
} from './components/AppChrome'
import { AppLayout } from './components/layout/AppLayout'

function App() {
  void assetRefreshToken
  const [group, setGroup] = useState(loadInitialGroup)
  const initialGroupRef = useRef(group)
  const saveSequenceRef = useRef(0)
  const { routeVersion, bumpRouteVersion } = useHashRouteVersion()
  const [session, setSession] = useState<SessionState>(() => loadRouteSession(group))
  const [selectedMonth, setSelectedMonth] = useState(() => session.selectedMonth ?? group.month)
  const [copied, setCopied] = useState<string | null>(null)
  const [entryError, setEntryError] = useState<string | null>(null)
  const [linkMenuOpen, setLinkMenuOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [mobileScheduleTool, setMobileScheduleTool] = useState<MobileScheduleTool>(null)
  const [leaveHomeConfirmOpen, setLeaveHomeConfirmOpen] = useState(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    isRemotePersistenceEnabled() ? 'loading' : 'local',
  )
  const [groupNameDraft, setGroupNameDraft] = useState(group.name)
  const {
    changeHomeMonth,
    changeHomeNickname,
    changeHomePassword,
    homeDraft,
    moveHomeMonth,
    toggleHomeAvailability,
  } = useHomeDraft()
  const {
    changeOwnerLoginDraft,
    ownerLoginDraft,
    ownerLoginError,
    resetOwnerLoginDraft,
    setOwnerLoginError,
  } = useOwnerLoginDraft()
  const [profileError, setProfileError] = useState<string | null>(null)
  const [leavePassword, setLeavePassword] = useState('')
  const [leaveError, setLeaveError] = useState<string | null>(null)
  const [dismissedOwnerAccessNoticeKey, setDismissedOwnerAccessNoticeKey] = useState<string | null>(null)
  const [pendingConfirmation, setPendingConfirmation] = useState<PendingConfirmation | null>(null)
  const isSyncLoading = syncStatus === 'loading'

  const activeParticipants = useMemo(() => group.participants.filter(isActiveParticipant), [group.participants])
  const participant = activeParticipants.find((candidate) => candidate.id === session.participantId)
  const participantId = participant?.id

  const { persist } = useGroupPersistenceActions(
    session,
    participantId,
    saveSequenceRef,
    setGroup,
    setGroupNameDraft,
    setSyncStatus,
  )
  const memberUrl = buildGroupUrl(group, 'member')
  const ownerUrl = buildGroupUrl(group, 'owner')
  const sessionRole = session.role
  const sessionView = session.view
  const sessionLedgerTab = session.ledgerTab
  const isOwner = sessionRole === 'owner'
  const isTreasurer = sessionRole === 'treasurer'
  const treasurerParticipant = activeTreasurerParticipant(group)
  const isAssignedTreasurer = Boolean(participant && participant.id === treasurerParticipant?.id)
  const displayRoleLabel = isOwner ? '모임장' : isTreasurer || isAssignedTreasurer ? '총무' : '멤버'
  const currentOwnerAccessNoticeKey =
    isOwner && participant && isGroupRoute(group) ? ownerAccessNoticeKey(group) : null
  const ownerAccessNoticeOpen = Boolean(
    currentOwnerAccessNoticeKey &&
      dismissedOwnerAccessNoticeKey !== currentOwnerAccessNoticeKey &&
      !hasSeenOwnerAccessNotice(group),
  )
  const canManageLedger = isOwner || isTreasurer || isAssignedTreasurer
  const canCopyMemberLink =
    isOwner ||
    ((isTreasurer || isAssignedTreasurer) && group.settings.canTreasurerCopyMemberLink) ||
    (!(isTreasurer || isAssignedTreasurer) && group.settings.canMembersCopyMemberLink)
  const groupShareId = group.shareId
  const groupOwnerKey = group.ownerKey
  const groupMemberKey = group.memberKey
  const groupTreasurerKey = group.treasurerKey
  const {
    changeMemberNoteDraft,
    memberNoteDrafts,
    memberNotes,
    resetMemberNotes,
    saveMemberNote,
  } = useMemberNotes(group, sessionRole, participantId, setSyncStatus)
  const calendarCells = useMemo(() => buildCalendarCells(selectedMonth), [selectedMonth])
  const monthlyAvailability = group.availability.filter((entry) => entry.date.startsWith(selectedMonth))
  const duesTotal = group.dues.reduce((total, entry) => total + entry.amount, 0)
  const incomeTotal = group.incomes.reduce((total, entry) => total + entry.amount, 0)
  const ledgerIncomeTotal = duesTotal + incomeTotal
  const expenseTotal = group.expenses.reduce((total, entry) => total + entry.amount, 0)
  const balance = ledgerIncomeTotal - expenseTotal
  const participantStats = activeParticipants.map((member) => ({
    participant: member,
    count: monthlyAvailability.filter((entry) => entry.participantId === member.id).length,
    dues: group.dues
      .filter((entry) => entry.participantId === member.id)
      .reduce((total, entry) => total + entry.amount, 0),
  }))
  const {
    addBulkDues,
    addDue,
    addExpense,
    addIncome,
    createMeetup,
    deleteDue,
    deleteExpense,
    deleteIncome,
    deleteMeetup,
    updateDue,
    updateDueTargets,
    updateExpense,
    updateIncome,
    updateMeetup,
  } = useLedgerActions({
    activeParticipants,
    canManageLedger,
    group,
    persist,
    requestDeleteConfirmation,
  })
  const {
    assignTreasurer,
    clearTreasurer,
    createParticipant,
    removeParticipant,
    renameGroup,
    resetParticipantPassword,
    rotateOwnerLink,
    transferOwner,
    updateShareSetting,
  } = useOwnerManagementActions({
    activeParticipants,
    group,
    groupNameDraft,
    isOwner,
    participant,
    participantId,
    persist,
    saveSequenceRef,
    session,
    setDismissedOwnerAccessNoticeKey,
    setGroup,
    setGroupNameDraft,
    setPendingConfirmation,
    setSession,
    setSyncStatus,
  })

  const {
    updateSession,
    changeView,
    openMobileScheduleTool: openMobileScheduleToolHook,
    changeLedgerTab,
    changeMonth,
  } = useAppNavigation({
    group,
    session,
    setSession,
    setSelectedMonth,
    setLinkMenuOpen,
    setProfileMenuOpen,
    setMobileMenuOpen,
    setMobileScheduleTool,
  })

  const { setAvailabilityForDates, toggleAvailability } = useAvailabilityActions({
    group,
    participant,
    persist,
  })

  const {
    addSpecialDay,
    changeSpecialDayDraft,
    deleteSpecialDay,
    resetSpecialDayDraft,
    specialDayDraft,
    updateSpecialDay,
  } = useSpecialDaysActions({
    group,
    persist,
    requestDeleteConfirmation,
  })

  const resetGroupScopedUi = useCallback(() => {
    setEntryError(null)
    setCopied(null)
    setLinkMenuOpen(false)
    setProfileMenuOpen(false)
    setMobileMenuOpen(false)
    setLeaveHomeConfirmOpen(false)
    setMobileScheduleTool(null)
    setProfileError(null)
    setLeavePassword('')
    setLeaveError(null)
    resetMemberNotes()
    resetSpecialDayDraft()
  }, [resetMemberNotes, resetSpecialDayDraft])

  const {
    renameSelf,
    leaveGroup,
  } = useProfileActions({
    group,
    session,
    participant,
    isOwner,
    leavePassword,
    persist,
    resetGroupScopedUi,
    saveSequenceRef,
    setGroup,
    setGroupNameDraft,
    setProfileError,
    setLeaveError,
    setLeavePassword,
    setSession,
    setSyncStatus,
  })

  const {
    confirmOwnerLoginHome,
    createGroupFromHome,
    enterGroup,
    loginOwnerFromHome,
    openOwnerLoginHome,
  } = useGroupEntryActions({
    activeParticipants,
    bumpRouteVersion,
    group,
    homeDraft,
    ownerLoginDraft,
    persist,
    resetGroupScopedUi,
    resetOwnerLoginDraft,
    saveSequenceRef,
    session,
    setEntryError,
    setGroup,
    setGroupNameDraft,
    setLeaveHomeConfirmOpen,
    setOwnerLoginError,
    setSelectedMonth,
    setSession,
    setSyncStatus,
    updateSession,
  })

  useEffect(() => {
    let cancelled = false
    saveSequenceRef.current += 1
    const route = parseGroupRoute()

    async function loadRemoteRouteGroup() {
      if (!isRemotePersistenceEnabled()) return

      if (!route?.shareId) {
        resetGroupScopedUi()
        setSyncStatus('local')
        return
      }

      try {
        if (route.seed) {
          const initialGroup = initialGroupRef.current
          await saveRemoteGroup(
            initialGroup,
            accessKeyFor(initialGroup, route.mode === initialGroup.ownerKey ? 'owner' : route.mode === initialGroup.treasurerKey ? 'treasurer' : 'member'),
          )
          if (!cancelled) setSyncStatus('synced')
          return
        }

        setSyncStatus('loading')
        const remoteGroup = await loadRemoteGroup(route.shareId, routeAccessKey(route))
        if (cancelled) return
        if (!remoteGroup) {
          setSyncStatus('error')
          return
        }
        const nextGroup = withDefaultGroupFields(remoteGroup)
        const nextSession = loadRouteSession(nextGroup)
        saveGroup(nextGroup)
        setGroup(nextGroup)
        setSelectedMonth(nextSession.selectedMonth ?? nextGroup.month)
        setGroupNameDraft(nextGroup.name)
        setSession(nextSession)
        resetGroupScopedUi()
        setSyncStatus('synced')
      } catch (error) {
        console.error(error)
        if (!cancelled) setSyncStatus('error')
      }
    }

    void loadRemoteRouteGroup()

    return () => {
      cancelled = true
    }
  }, [resetGroupScopedUi, routeVersion])

  useRemoteGroupSubscription({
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
  })

  function requestDeleteConfirmation(label: string, onConfirm: () => void) {
    setPendingConfirmation({
      title: '삭제할까요?',
      message: `${label} 항목을 삭제합니다. 삭제한 내용은 되돌릴 수 없습니다.`,
      confirmLabel: '삭제',
      onConfirm,
    })
  }

  function confirmPendingAction() {
    const confirmation = pendingConfirmation
    if (!confirmation) return
    setPendingConfirmation(null)
    confirmation.onConfirm()
  }

  async function copyLink(label: string, url: string) {
    await navigator.clipboard?.writeText(url)
    setCopied(label)
    window.setTimeout(() => setCopied(null), 1400)
  }

  if (isInviteRoute() && !isGroupRoute(group) && syncStatus === 'loading') {
    return <LoadingInviteScreen />
  }

  if (isInviteRoute() && !isGroupRoute(group)) {
    return <InvalidInviteScreen />
  }

  if (!isGroupRoute(group)) {
    return (
      <HomeScreen
        draft={homeDraft}
        ownerLoginDraft={ownerLoginDraft}
        ownerLoginError={ownerLoginError}
        calendarCells={buildCalendarCells(homeDraft.month)}
        onChangeMonth={changeHomeMonth}
        onChangeNickname={changeHomeNickname}
        onChangeOwnerLoginDraft={changeOwnerLoginDraft}
        onChangePassword={changeHomePassword}
        onCreateGroup={createGroupFromHome}
        onMoveMonth={moveHomeMonth}
        onLoginOwner={loginOwnerFromHome}
        onToggleAvailability={toggleHomeAvailability}
      />
    )
  }

  if (!participant) {
    return (
      <ParticipantEntryScreen
        roleLabelText={roleLabel(session.role)}
        groupName={group.name}
        entryError={entryError}
        onSubmit={enterGroup}
      />
    )
  }

  const workspaceClassName = `workspace ${
    session.view === 'ledger' ? 'ledger-workspace' : session.view === 'manage' ? 'management-workspace' : 'schedule-workspace'
  }`

  return (
    <AppLayout
      canCopyMemberLink={canCopyMemberLink}
      canManageLedger={canManageLedger}
      changeView={changeView}
      copied={copied}
      copyLink={copyLink}
      dialogSlot={
        <>
          {ownerAccessNoticeOpen && (
            <OwnerAccessNotice
              copied={copied}
              onClose={() => {
                markOwnerAccessNoticeSeen(group)
                setDismissedOwnerAccessNoticeKey(currentOwnerAccessNoticeKey)
              }}
              onCopyGroupCode={() => copyLink('groupCode', groupCodeLabel(group.shareId))}
              onCopyOwnerLink={() => copyLink('owner', ownerUrl)}
            />
          )}
          {pendingConfirmation && (
            <ConfirmActionDialog
              title={pendingConfirmation.title}
              message={pendingConfirmation.message}
              confirmLabel={pendingConfirmation.confirmLabel}
              onCancel={() => setPendingConfirmation(null)}
              onConfirm={confirmPendingAction}
            />
          )}
          {leaveHomeConfirmOpen && (
            <LeaveHomeConfirmDialog
              onCancel={() => setLeaveHomeConfirmOpen(false)}
              onConfirm={confirmOwnerLoginHome}
            />
          )}
        </>
      }
      displayRoleLabel={displayRoleLabel}
      groupName={group.name}
      isOwner={isOwner}
      leaveError={leaveError}
      leaveGroup={leaveGroup}
      leavePassword={leavePassword}
      linkMenuOpen={linkMenuOpen}
      memberUrl={memberUrl}
      mobileMenuOpen={mobileMenuOpen}
      onOpenOwnerLoginHome={openOwnerLoginHome}
      openMobileScheduleTool={openMobileScheduleToolHook}
      ownerUrl={ownerUrl}
      participant={participant}
      profileError={profileError}
      profileMenuOpen={profileMenuOpen}
      renameSelf={renameSelf}
      sessionView={session.view}
      setLeaveError={setLeaveError}
      setLeavePassword={setLeavePassword}
      setLinkMenuOpen={setLinkMenuOpen}
      setMobileMenuOpen={setMobileMenuOpen}
      setProfileError={setProfileError}
      setProfileMenuOpen={setProfileMenuOpen}
      syncStatus={syncStatus}
      workspaceClassName={workspaceClassName}
    >
      {session.view === 'schedule' ? (
        <ScheduleView
              group={group}
              calendarCells={calendarCells}
              month={selectedMonth}
              participant={participant}
              memberNoteDrafts={memberNoteDrafts}
              memberNotes={memberNotes}
              specialDayDraft={specialDayDraft}
              stats={participantStats}
              activeParticipantCount={activeParticipants.length}
              canManageLedger={canManageLedger}
              onChangeMonth={changeMonth}
              onChangeMemberNoteDraft={changeMemberNoteDraft}
              onMoveMonth={(offset) => changeMonth(shiftMonth(selectedMonth, offset))}
              onAddSpecialDay={addSpecialDay}
              onChangeSpecialDayDraft={changeSpecialDayDraft}
              onCreateMeetup={createMeetup}
              onDeleteSpecialDay={deleteSpecialDay}
              onUpdateSpecialDay={updateSpecialDay}
              onDeleteMeetup={deleteMeetup}
              onUpdateMeetup={updateMeetup}
              mobileScheduleTool={mobileScheduleTool}
              onCloseMobileScheduleTool={() => setMobileScheduleTool(null)}
              onSaveMemberNote={saveMemberNote}
              onSetAvailabilityForDates={setAvailabilityForDates}
              onToggleAvailability={toggleAvailability}
            />
          ) : session.view === 'ledger' ? (
            <LedgerView
              group={group}
              activeParticipants={activeParticipants}
              activeTab={session.ledgerTab}
              balance={balance}
              duesTotal={duesTotal}
              incomeTotal={incomeTotal}
              ledgerIncomeTotal={ledgerIncomeTotal}
              expenseTotal={expenseTotal}
              canManageLedger={canManageLedger}
              onAddDue={addDue}
              onAddBulkDues={addBulkDues}
              onAddIncome={addIncome}
              onAddExpense={addExpense}
              onChangeTab={changeLedgerTab}
              onDeleteDue={deleteDue}
              onDeleteIncome={deleteIncome}
              onDeleteExpense={deleteExpense}
              onUpdateDue={updateDue}
              onUpdateIncome={updateIncome}
              onUpdateExpense={updateExpense}
              onCreateMeetup={createMeetup}
              onDeleteMeetup={deleteMeetup}
              onUpdateMeetup={updateMeetup}
              onUpdateDueTargets={updateDueTargets}
            />
          ) : (
            <ManageView
              copied={copied}
              group={group}
              activeParticipants={activeParticipants}
              groupNameDraft={groupNameDraft}
              onChangeGroupNameDraft={setGroupNameDraft}
              onCopyGroupCode={() => copyLink('groupCode', groupCodeLabel(group.shareId))}
              onAssignTreasurer={assignTreasurer}
              onClearTreasurer={clearTreasurer}
              onCreateParticipant={createParticipant}
              onRemoveParticipant={removeParticipant}
              onResetParticipantPassword={resetParticipantPassword}
              onRenameGroup={renameGroup}
              onRotateOwnerLink={rotateOwnerLink}
              onTransferOwner={transferOwner}
              onUpdateShareSetting={updateShareSetting}
              selfParticipantId={participant.id}
              treasurerParticipant={treasurerParticipant}
            />
          )}
    </AppLayout>
  )
}

export default App
