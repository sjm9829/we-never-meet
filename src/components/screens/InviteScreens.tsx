import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { Participant } from '../../groupTypes'

export function InvalidInviteScreen() {
  return (
    <main className="landing-shell">
      <section className="landing-panel narrow">
        <p className="eyebrow">링크 오류</p>
        <h1>방을 찾을 수 없어요</h1>
        <p>모임장이 복사한 입장 링크를 다시 받아주세요.</p>
        <a className="primary-action text-link" href="/">
          처음부터 시작
        </a>
      </section>
    </main>
  )
}

export function LoadingInviteScreen() {
  return (
    <main className="landing-shell">
      <section className="landing-panel narrow">
        <p className="eyebrow">입장 링크</p>
        <h1>방을 불러오는 중이에요</h1>
        <p>서버에 저장된 모임 정보를 확인하고 있습니다.</p>
      </section>
    </main>
  )
}

export function ParticipantEntryScreen({
  roleLabelText,
  groupName,
  existingParticipants = [],
  entryError,
  onSubmit,
}: {
  roleLabelText: string
  groupName: string
  existingParticipants?: Participant[]
  entryError: string | null
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const [nickname, setNickname] = useState('')
  const passwordInputRef = useRef<HTMLInputElement>(null)
  const normalizedNickname = nickname.trim().toLowerCase()

  function selectExistingNickname(memberNickname: string) {
    setNickname(memberNickname)
    passwordInputRef.current?.focus()
  }

  return (
    <main className="landing-shell">
      <section className="landing-panel narrow entry-panel">
        <p className="eyebrow">{roleLabelText} 입장</p>
        <h1>{groupName}</h1>
        <form onSubmit={onSubmit} className="nickname-form entry-nickname-form">
          <label className="entry-field">
            <span>닉네임</span>
            <input
              name="nickname"
              value={nickname}
              onChange={(event) => setNickname(event.currentTarget.value)}
              placeholder="새 닉네임을 입력하거나 아래에서 선택"
              autoFocus
            />
          </label>
          {existingParticipants.length > 0 && (
            <div className="entry-member-picker" aria-label="기존 닉네임 선택">
              <span className="entry-member-picker-label">기존 멤버 선택</span>
              <div className="entry-member-list">
                {existingParticipants.map((member) => {
                  const selected = normalizedNickname === member.nickname.trim().toLowerCase()
                  return (
                    <button
                      key={member.id}
                      type="button"
                      className={selected ? 'entry-member-option is-selected' : 'entry-member-option'}
                      aria-pressed={selected}
                      onClick={() => selectExistingNickname(member.nickname)}
                    >
                      <i style={{ background: member.color }} aria-hidden="true" />
                      <span>{member.nickname}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          <label className="entry-field">
            <span>비밀번호</span>
            <input
              ref={passwordInputRef}
              name="password"
              type="password"
              placeholder="닉네임 비밀번호 (4자 이상)"
            />
          </label>
          <button type="submit" className="primary-action entry-submit-action">
            입장
          </button>
        </form>
        {entryError && <p className="form-error">{entryError}</p>}
      </section>
    </main>
  )
}
