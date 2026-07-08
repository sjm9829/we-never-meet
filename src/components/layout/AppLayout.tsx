import {
  CalendarCheck,
  House,
  PiggyBank,
  Settings,
} from 'lucide-react'
import type { Dispatch, FormEvent, ReactNode, SetStateAction } from 'react'
import type { Participant, View } from '../../groupTypes'
import type { SyncStatus } from '../../appState'
import type { MobileScheduleTool } from '../../types/ui'
import { MobileHeaderMenu } from './MobileHeaderMenu'
import { SyncPill } from '../chrome/SyncPill'
import { NavButton } from '../AppChrome'
import { LinkMenu } from './LinkMenu'
import { ProfileMenu } from './ProfileMenu'

export function AppLayout({
  canCopyMemberLink,
  canManageLedger,
  changeView,
  children,
  copied,
  copyLink,
  dialogSlot,
  displayRoleLabel,
  groupName,
  isOwner,
  leaveError,
  leaveGroup,
  leavePassword,
  linkMenuOpen,
  memberUrl,
  mobileMenuOpen,
  onOpenOwnerLoginHome,
  openMobileScheduleTool,
  ownerUrl,
  participant,
  profileError,
  profileMenuOpen,
  renameSelf,
  sessionView,
  setLeaveError,
  setLeavePassword,
  setLinkMenuOpen,
  setMobileMenuOpen,
  setProfileError,
  setProfileMenuOpen,
  syncStatus,
  workspaceClassName,
}: {
  canCopyMemberLink: boolean
  canManageLedger: boolean
  changeView: (view: View) => void
  children: ReactNode
  copied: string | null
  copyLink: (label: string, url: string) => void | Promise<void>
  dialogSlot: ReactNode
  displayRoleLabel: string
  groupName: string
  isOwner: boolean
  leaveError: string | null
  leaveGroup: () => void
  leavePassword: string
  linkMenuOpen: boolean
  memberUrl: string
  mobileMenuOpen: boolean
  onOpenOwnerLoginHome: () => void
  openMobileScheduleTool: (tool: Exclude<MobileScheduleTool, null>) => void
  ownerUrl: string
  participant: Participant
  profileError: string | null
  profileMenuOpen: boolean
  renameSelf: (event: FormEvent<HTMLFormElement>) => void
  sessionView: View
  setLeaveError: Dispatch<SetStateAction<string | null>>
  setLeavePassword: Dispatch<SetStateAction<string>>
  setLinkMenuOpen: Dispatch<SetStateAction<boolean>>
  setMobileMenuOpen: Dispatch<SetStateAction<boolean>>
  setProfileError: Dispatch<SetStateAction<string | null>>
  setProfileMenuOpen: Dispatch<SetStateAction<boolean>>
  syncStatus: SyncStatus
  workspaceClassName: string
}) {
  const viewPanelId =
    sessionView === 'schedule'
      ? 'view-panel-schedule'
      : sessionView === 'manage'
        ? 'view-panel-manage'
        : 'view-panel-ledger'
  const activeTabId =
    sessionView === 'schedule'
      ? 'view-tab-schedule'
      : sessionView === 'manage'
        ? 'view-tab-manage'
        : 'view-tab-ledger'

  return (
    <main className="app-shell">
      {dialogSlot}

      <aside className="sidebar">
        <div className="app-header-inner">
          <button type="button" className="brand app-brand-home" aria-label="달력으로 이동" onClick={() => changeView('schedule')}>
            <div className="brand-mark">W</div>
            <div className="brand-copy">
              <strong className="brand-name">We Never Meet</strong>
              <div className="brand-title-row">
                <h1>{groupName}</h1>
                <SyncPill status={syncStatus} className="desktop-header-sync" />
              </div>
            </div>
          </button>

          <MobileHeaderMenu
            open={mobileMenuOpen}
            onOpenChange={setMobileMenuOpen}
            participant={participant}
            displayRoleLabel={displayRoleLabel}
            syncStatus={syncStatus}
            isOwner={isOwner}
            canManageLedger={canManageLedger}
            canCopyMemberLink={canCopyMemberLink}
            memberUrl={memberUrl}
            ownerUrl={ownerUrl}
            copied={copied}
            profileError={profileError}
            changeView={changeView}
            openMobileScheduleTool={openMobileScheduleTool}
            renameSelf={renameSelf}
            setProfileError={setProfileError}
            copyLink={copyLink}
            openOwnerLoginHome={onOpenOwnerLoginHome}
          />

          <div className="header-tools">
            <ProfileMenu
              displayRoleLabel={displayRoleLabel}
              isOwner={isOwner}
              leaveError={leaveError}
              leaveGroup={leaveGroup}
              leavePassword={leavePassword}
              open={profileMenuOpen}
              participant={participant}
              profileError={profileError}
              renameSelf={renameSelf}
              setLeaveError={setLeaveError}
              setLeavePassword={setLeavePassword}
              setLinkMenuOpen={setLinkMenuOpen}
              setOpen={setProfileMenuOpen}
              setProfileError={setProfileError}
            />

            <div className="header-action-group">
              <LinkMenu
                canCopyMemberLink={canCopyMemberLink}
                copied={copied}
                copyLink={copyLink}
                isOwner={isOwner}
                memberUrl={memberUrl}
                open={linkMenuOpen}
                ownerUrl={ownerUrl}
                setOpen={setLinkMenuOpen}
                setProfileMenuOpen={setProfileMenuOpen}
              />
              <button type="button" className="header-home-action" onClick={onOpenOwnerLoginHome}>
                <House size={16} />
                처음 화면으로
              </button>
            </div>
          </div>
        </div>
      </aside>

      <nav className="mobile-primary-nav" aria-label="주요 기능">
        <button
          type="button"
          className={sessionView === 'schedule' ? 'active' : undefined}
          aria-current={sessionView === 'schedule' ? 'page' : undefined}
          onClick={() => changeView('schedule')}
        >
          <CalendarCheck size={18} />
          <span>달력</span>
        </button>
        <button
          type="button"
          className={sessionView === 'ledger' ? 'active' : undefined}
          aria-current={sessionView === 'ledger' ? 'page' : undefined}
          onClick={() => changeView('ledger')}
        >
          <PiggyBank size={18} />
          <span>회비장</span>
        </button>
      </nav>

      <section className={workspaceClassName}>
        <header className="topbar">
          <nav className="view-tabs" aria-label="앱 화면">
            <NavButton
              id="view-tab-schedule"
              controls="view-panel-schedule"
              active={sessionView === 'schedule'}
              icon={<CalendarCheck size={17} />}
              label="달력"
              onClick={() => changeView('schedule')}
            />
            <NavButton
              id="view-tab-ledger"
              controls="view-panel-ledger"
              active={sessionView === 'ledger'}
              icon={<PiggyBank size={17} />}
              label="회비장"
              onClick={() => changeView('ledger')}
            />
            {isOwner && (
              <NavButton
                id="view-tab-manage"
                controls="view-panel-manage"
                active={sessionView === 'manage'}
                icon={<Settings size={17} />}
                label="모임 관리"
                onClick={() => changeView('manage')}
              />
            )}
          </nav>
        </header>

        <div id={viewPanelId} className="view-panel" role="tabpanel" aria-labelledby={activeTabId}>
          {children}
        </div>
      </section>
    </main>
  )
}
