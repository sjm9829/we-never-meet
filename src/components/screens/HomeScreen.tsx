import type { FormEvent } from 'react'
import { DateNotes, MonthNavigator, MonthlyDateNotes } from '../../components/calendarShared'
import { calendarDayClass, weekdayToneClass, type CalendarCell } from '../../lib/calendarUtils'
import type { HomeDraft, OwnerLoginDraft } from '../../types/ui'

function HomeScreen({
  draft,
  entryError,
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
  entryError: string | null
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
    <main className="app-shell home-app home-landing">
      <header className="home-topbar">
        <div className="home-topbar-inner">
          <div className="brand">
            <div className="brand-mark">W</div>
            <div>
              <h1>We Never Meet</h1>
              <p className="eyebrow">링크 하나로 일정 맞추고 회비까지 정리하는 모임 공간</p>
            </div>
          </div>
        </div>
      </header>

      <div className="home-main-grid">
        <section className="home-entry-column">
          <section className="panel home-create-card">
            <div className="home-card-head">
              <h2>새 모임 만들기</h2>
              <p>모임 이름과 닉네임만 입력하면 바로 공유 링크가 만들어집니다.</p>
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
                모임 만들기
              </button>
              {entryError && <p className="form-error">{entryError}</p>}
            </form>
          </section>

          <details className="panel owner-login-panel home-login-card">
            <summary className="home-login-summary">
              <span>이미 만든 모임이 있나요?</span>
              <strong>모임장 로그인</strong>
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
                로그인
              </button>
            </form>
            {ownerLoginError && <p className="form-error">{ownerLoginError}</p>}
          </details>
        </section>

        <section className="home-calendar-column">
          <div className="panel calendar-panel">
            <div className="panel-header home-calendar-header">
              <div>
                <h3>가능한 날짜 미리 찍어두기</h3>
                <span>선택한 날짜는 모임을 만들 때 자동으로 반영됩니다.</span>
              </div>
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
            <div className="home-selected-bar">
              <div className="home-selected-summary">
                <strong>선택한 날짜</strong>
                {draft.availability.length === 0 ? (
                  <span>없음</span>
                ) : (
                  <div className="home-selected-chips">
                    {draft.availability.map((date) => (
                      <span key={date}>{date}</span>
                    ))}
                  </div>
                )}
              </div>
              <MonthlyDateNotes calendarCells={calendarCells} specialDays={[]} meetups={[]} />
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}

export default HomeScreen
