import { CheckCircle2, X } from 'lucide-react'
import type { FormEvent } from 'react'
import type { Participant } from '../groupTypes'
import { buildMemberDueSummaries, buildMemberMonthlyDueMatrix } from '../lib/ledgerUtils'

const krw = new Intl.NumberFormat('ko-KR', {
  style: 'currency',
  currency: 'KRW',
  maximumFractionDigits: 0,
})

function dueTargetFieldName(participantId: string) {
  return `dueTarget:${participantId}`
}

export function MemberDueDetailDialog({
  participants,
  matrix,
  onClose,
}: {
  participants: Participant[]
  matrix: ReturnType<typeof buildMemberMonthlyDueMatrix>
  onClose: () => void
}) {
  return (
    <div className="dialog-backdrop" role="presentation">
      <section className="member-due-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="member-due-detail-title">
        <div className="member-due-detail-header">
          <div>
            <span>월별 납부 상세</span>
            <h3 id="member-due-detail-title">멤버별 납부 현황</h3>
          </div>
          <button type="button" className="secondary-action icon-action" aria-label="월별 납부 상세 닫기" onClick={onClose}>
            <X size={17} />
          </button>
        </div>
        <div className="member-due-table-scroll">
          {matrix.rows.length > 0 ? (
            <table className="member-due-table">
              <thead>
                <tr>
                  <th scope="col">월</th>
                  {participants.map((participant) => (
                    <th key={participant.id} scope="col">
                      {participant.nickname}
                    </th>
                  ))}
                  <th scope="col">합계</th>
                </tr>
              </thead>
              <tbody>
                {matrix.rows.map((row) => (
                  <tr key={`${row.kind}-${row.label}`} className={row.kind === 'yearTotal' ? 'is-year-total' : undefined}>
                    <th scope="row">{row.label}</th>
                    {participants.map((participant) => {
                      const amount = row.amounts[participant.id] ?? 0
                      return (
                        <td key={participant.id}>{amount > 0 ? krw.format(amount) : '-'}</td>
                      )
                    })}
                    <td>{row.totalAmount > 0 ? krw.format(row.totalAmount) : '-'}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">전체 합계</th>
                  {participants.map((participant) => (
                    <td key={participant.id}>
                      {(matrix.totals[participant.id] ?? 0) > 0 ? krw.format(matrix.totals[participant.id] ?? 0) : '-'}
                    </td>
                  ))}
                  <td>{matrix.grandTotal > 0 ? krw.format(matrix.grandTotal) : '-'}</td>
                </tr>
              </tfoot>
            </table>
          ) : (
            <p className="member-due-empty">아직 납부내역이 없습니다.</p>
          )}
        </div>
      </section>
    </div>
  )
}

export function DueTargetDialog({
  summaries,
  onSubmit,
  onClose,
}: {
  summaries: ReturnType<typeof buildMemberDueSummaries>
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onClose: () => void
}) {
  function submitTargets(event: FormEvent<HTMLFormElement>) {
    onSubmit(event)
    onClose()
  }

  return (
    <div className="dialog-backdrop" role="presentation">
      <section className="due-target-dialog" role="dialog" aria-modal="true" aria-labelledby="due-target-dialog-title">
        <div className="member-due-detail-header">
          <div>
            <span>총액 기준</span>
            <h3 id="due-target-dialog-title">개인별 납부 목표액</h3>
          </div>
          <button type="button" className="secondary-action icon-action" aria-label="개인별 납부 목표액 닫기" onClick={onClose}>
            <X size={17} />
          </button>
        </div>
        <form className="due-target-form due-target-dialog-form" onSubmit={submitTargets}>
          {summaries.map((summary) => (
            <label key={summary.participant.id}>
              <span title={summary.participant.nickname}>{summary.participant.nickname}</span>
              <input
                name={dueTargetFieldName(summary.participant.id)}
                type="number"
                min="0"
                step="1000"
                defaultValue={summary.explicitTargetAmount ?? ''}
                aria-label={`${summary.participant.nickname} 총 납부 목표액`}
              />
            </label>
          ))}
          <div className="due-target-dialog-actions">
            <button type="button" className="secondary-action" onClick={onClose}>
              취소
            </button>
            <button type="submit" className="primary-action">
              <CheckCircle2 size={16} />
              목표액 저장
            </button>
          </div>
        </form>
      </section>
    </div>
  )
}
