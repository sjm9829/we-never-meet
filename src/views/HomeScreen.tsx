import { CalendarPlus, Crown, DoorOpen, LockKeyhole } from 'lucide-react'
import type { FormEvent } from 'react'
import { DateNotes, MonthNavigator, MonthlyDateNotes } from '../components/calendarShared'
import { calendarDayClass, weekdayToneClass, type CalendarCell } from '../lib/calendarUtils'

export type HomeDraft = {
  month: string
  nickname: string
  password: string
  availability: string[]
}

export type OwnerLoginDraft = {
  groupCode: string
  nickname: string
  password: string
}

function HomeScreen({
  draft,
  ownerLoginDraft,
  ownerLoginError,
  calendarCells,
  onChangeMonth,
  onChangeNickname,
  onChangeOwnerLoginDraft,
  onChangePassword,
  onCreateGroup,
  onMoveMonth,
  onLoginOwner,
  onToggleAvailability,
}: {
  draft: HomeDraft
  ownerLoginDraft: OwnerLoginDraft
  ownerLoginError: string | null
  calendarCells: CalendarCell[]
  onChangeMonth: (month: string) => void
  onChangeNickname: (nickname: string) => void
  onChangeOwnerLoginDraft: (field: keyof OwnerLoginDraft, value: string) => void
  onChangePassword: (password: string) => void
  onCreateGroup: (event: FormEvent<HTMLFormElement>) => void
  onMoveMonth: (offset: number) => void
  onLoginOwner: (event: FormEvent<HTMLFormElement>) => void
  onToggleAvailability: (date: string) => void
}) {
  return (
    <main className="app-shell home-app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">W</div>
          <div>
            <p className="eyebrow">모임 캘린더</p>
            <h1>We Never Meet</h1>
          </div>
        </div>

        <section className="identity-card">
          <span aria-hidden="true" />
          <div>
            <strong>{draft.nickname.trim() || '익명'}</strong>
            <small>일정 선택</small>
          </div>
        </section>

        <section className="link-panel home-create-panel">
          <div className="section-title">
            <CalendarPlus size={18} />
            <h2>모임 만들기</h2>
          </div>
          <form className="home-create-form" onSubmit={onCreateGroup}>
            <label>
              모임 이름
              <input name="groupName" placeholder="예: 주말 모임" />
            </label>
            <label>
              내 닉네임
              <input
                value={draft.nickname}
                onChange={(event) => onChangeNickname(event.currentTarget.value)}
                placeholder="예: 멤버 A"
              />
            </label>
            <label>
              닉네임 비밀번호
              <input
                value={draft.password}
                onChange={(event) => onChangePassword(event.currentTarget.value)}
                type="password"
                placeholder="4자 이상"
              />
            </label>
            <button type="submit" className="primary-action">
              <LockKeyhole size={16} />
              모임 만들기
            </button>
          </form>
        </section>

        <details className="link-panel owner-login-panel">
          <summary className="section-title">
            <Crown size={18} />
            <h2>모임장 로그인</h2>
          </summary>
          <form className="home-create-form" onSubmit={onLoginOwner}>
            <label>
              모임 코드
              <input
                value={ownerLoginDraft.groupCode}
                onChange={(event) => onChangeOwnerLoginDraft('groupCode', event.currentTarget.value)}
                placeholder="예: ABC123"
              />
            </label>
            <label>
              모임장 닉네임
              <input
                value={ownerLoginDraft.nickname}
                onChange={(event) => onChangeOwnerLoginDraft('nickname', event.currentTarget.value)}
                placeholder="처음 만든 닉네임"
              />
            </label>
            <label>
              닉네임 비밀번호
              <input
                value={ownerLoginDraft.password}
                onChange={(event) => onChangeOwnerLoginDraft('password', event.currentTarget.value)}
                type="password"
                placeholder="4자 이상"
              />
            </label>
            <button type="submit" className="secondary-action">
              <DoorOpen size={16} />
              로그인
            </button>
          </form>
          {ownerLoginError && <p className="form-error">{ownerLoginError}</p>}
        </details>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div>
            <h2>가능한 날짜 모두 선택하기</h2>
          </div>
        </header>

        <div className="screen-stack">
          <section className="schedule-layout">
            <div className="panel calendar-panel">
              <div className="panel-header">
                <MonthNavigator month={draft.month} onChangeMonth={onChangeMonth} onMoveMonth={onMoveMonth} />
              </div>
              <div className="calendar-weekdays" aria-hidden="true">
                {['일', '월', '화', '수', '목', '금', '토'].map((weekday) => (
                  <span key={weekday} className={weekdayToneClass(weekday)}>
                    {weekday}
                  </span>
                ))}
              </div>
              <div className="availability-calendar">
                {calendarCells.map((cell) => {
                  const selected = draft.availability.includes(cell.date)
                  return (
                    <button
                      type="button"
                      key={cell.date}
                      className={calendarDayClass(cell, selected, false)}
                      onClick={() => onToggleAvailability(cell.date)}
                      title={cell.holidayName}
                    >
                      <strong>{cell.day}</strong>
                      <DateNotes holidayName={cell.holidayName} specialDays={[]} meetups={[]} />
                      {selected && <span>가능</span>}
                    </button>
                  )
                })}
              </div>
            </div>

            <aside className="panel side-panel">
              <div className="panel-header compact">
                <div>
                  <h3>선택한 날짜</h3>
                </div>
              </div>
              <div className="participant-list">
                {draft.availability.length === 0 ? (
                  <article>
                    <span>없음</span>
                  </article>
                ) : (
                  draft.availability.map((date) => (
                    <article key={date}>
                      <span>{date}</span>
                    </article>
                  ))
                )}
              </div>
              <MonthlyDateNotes calendarCells={calendarCells} specialDays={[]} meetups={[]} />
            </aside>
          </section>
        </div>
      </section>
    </main>
  )
}

export default HomeScreen
