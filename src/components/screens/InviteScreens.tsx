import { DoorOpen } from 'lucide-react'
import type { FormEvent } from 'react'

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
  entryError,
  onSubmit,
}: {
  roleLabelText: string
  groupName: string
  entryError: string | null
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  return (
    <main className="landing-shell">
      <section className="landing-panel narrow">
        <p className="eyebrow">{roleLabelText} 입장</p>
        <h1>{groupName}</h1>
        <form onSubmit={onSubmit} className="nickname-form">
          <input name="nickname" placeholder="예: 멤버 A" autoFocus />
          <input name="password" type="password" placeholder="닉네임 비밀번호" />
          <button type="submit" className="primary-action">
            <DoorOpen size={16} />
            입장
          </button>
        </form>
        {entryError && <p className="form-error">{entryError}</p>}
      </section>
    </main>
  )
}
