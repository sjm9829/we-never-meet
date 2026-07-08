import type { FormEvent } from 'react'
import {
  krw,
  newId,
  normalizeDueTargetAmount,
} from '../appState'
import { dueTargetFieldName, normalizeMeetupId, resetLedgerForm, updateExpenseEntry } from '../lib/appFormUtils'
import { isMonth, monthsBetween } from '../lib/calendarUtils'
import type { GroupState, MeetupRecord, Participant } from '../groupTypes'
import { normalizeExpenseSplitParticipantIds } from '../lib/ledgerUtils'
import { today } from '../lib/calendarUtils'

type PersistGroup = (group: GroupState, actorParticipantId?: string) => void
type RequestDeleteConfirmation = (label: string, onConfirm: () => void) => void

export function useLedgerActions({
  activeParticipants,
  canManageLedger,
  group,
  persist,
  requestDeleteConfirmation,
}: {
  activeParticipants: Participant[]
  canManageLedger: boolean
  group: GroupState
  persist: PersistGroup
  requestDeleteConfirmation: RequestDeleteConfirmation
}) {
  function createMeetup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const title = String(data.get('title') ?? '').trim()
    const date = String(data.get('date') ?? '').trim()
    const place = String(data.get('place') ?? '').trim()
    const memo = String(data.get('memo') ?? '').trim()
    if (!title) return

    const nextRecord: MeetupRecord = {
      id: newId(),
      title,
      date,
      place,
      memo,
    }
    persist({ ...group, meetups: [nextRecord, ...group.meetups] })
    event.currentTarget.reset()
  }

  function addDue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(event.currentTarget)
    const participantId = String(data.get('participantId') ?? '')
    const amount = Number(data.get('amount') ?? 0)
    const date = String(data.get('date') ?? '').trim()
    const memo = String(data.get('memo') ?? '').trim()
    const keepContinuous = data.get('keepContinuous') === 'on'
    if (!participantId || amount <= 0) return

    persist({
      ...group,
      dues: [
        {
          id: newId(),
          participantId,
          amount,
          date: date || today(),
          memo: memo || '회비',
        },
        ...group.dues,
      ],
    })
    resetLedgerForm(form, keepContinuous, {
      participantId,
      date: date || today(),
      memo,
    })
  }

  function addBulkDues(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const participantIds = data.getAll('participantIds').map(String).filter(Boolean)
    const amount = Number(data.get('amount') ?? 0)
    const startMonth = String(data.get('startMonth') ?? '').trim()
    const endMonth = String(data.get('endMonth') ?? '').trim()
    const memo = String(data.get('memo') ?? '').trim() || '회비'
    if (participantIds.length === 0 || amount <= 0 || !isMonth(startMonth) || !isMonth(endMonth)) return

    const months = monthsBetween(startMonth, endMonth)
    if (months.length === 0) return

    const existingKeys = new Set(
      group.dues.map((entry) => `${entry.participantId}:${entry.date}:${entry.amount}:${entry.memo}`),
    )
    const nextDues = months.flatMap((month) =>
      participantIds
        .map((participantId) => ({
          id: newId(),
          participantId,
          amount,
          date: `${month}-01`,
          memo,
        }))
        .filter((entry) => !existingKeys.has(`${entry.participantId}:${entry.date}:${entry.amount}:${entry.memo}`)),
    )
    if (nextDues.length === 0) return

    persist({
      ...group,
      dues: [...nextDues, ...group.dues],
    })
    form.reset()
  }

  function addIncome(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const amount = Number(data.get('amount') ?? 0)
    const date = String(data.get('date') ?? '').trim()
    const memo = String(data.get('memo') ?? '').trim()
    if (amount <= 0) return

    persist({
      ...group,
      incomes: [
        {
          id: newId(),
          amount,
          date: date || today(),
          memo: memo || '기타 수입',
        },
        ...group.incomes,
      ],
    })
    form.reset()
  }

  function updateDueTargets(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canManageLedger) return

    const data = new FormData(event.currentTarget)
    const dueTargets = activeParticipants.flatMap((member) => {
      const monthlyAmount = normalizeDueTargetAmount(data.get(dueTargetFieldName(member.id)))
      return monthlyAmount > 0 ? [{ participantId: member.id, monthlyAmount }] : []
    })

    persist({ ...group, dueTargets })
  }

  function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(event.currentTarget)
    const payerName = String(data.get('payerName') ?? '').trim()
    const amount = Number(data.get('amount') ?? 0)
    const date = String(data.get('date') ?? '').trim()
    const category = String(data.get('category') ?? '').trim()
    const memo = String(data.get('memo') ?? '').trim()
    const meetupId = normalizeMeetupId(group.meetups, String(data.get('meetupId') ?? '').trim())
    const keepContinuous = data.get('keepContinuous') === 'on'
    const selectedSplitIds = data
      .getAll('splitParticipantIds')
      .map((value) => String(value))
      .filter(Boolean)
    const splitParticipantIds = normalizeExpenseSplitParticipantIds(selectedSplitIds, activeParticipants)
    if (!payerName || amount <= 0 || !category) return
    if (activeParticipants.length === 0) return
    if (selectedSplitIds.length === 0) return

    persist({
      ...group,
      expenses: [
        {
          id: newId(),
          payerName,
          amount,
          date: date || today(),
          category,
          memo: memo || category,
          ...(meetupId ? { meetupId } : {}),
          ...(splitParticipantIds ? { splitParticipantIds } : {}),
        },
        ...group.expenses,
      ],
    })
    resetLedgerForm(form, keepContinuous, {
      payerName,
      date: date || today(),
      category,
      meetupId: meetupId ?? '',
    })
  }

  function deleteDue(id: string) {
    const entry = group.dues.find((entry) => entry.id === id)
    const participantLabel = group.participants.find((member) => member.id === entry?.participantId)?.nickname
    const label = [participantLabel, entry?.memo, entry ? krw.format(entry.amount) : undefined].filter(Boolean).join(' · ')
    requestDeleteConfirmation(label || '납부내역', () => {
      persist({ ...group, dues: group.dues.filter((entry) => entry.id !== id) })
    })
  }

  function deleteIncome(id: string) {
    const entry = group.incomes.find((entry) => entry.id === id)
    const label = ['기타 수입', entry?.memo, entry ? krw.format(entry.amount) : undefined].filter(Boolean).join(' · ')
    requestDeleteConfirmation(label || '기타 수입', () => {
      persist({ ...group, incomes: group.incomes.filter((entry) => entry.id !== id) })
    })
  }

  function updateDue(id: string, nextEntry: { participantId: string; amount: number; date: string; memo: string }) {
    if (!nextEntry.participantId || nextEntry.amount <= 0) return
    persist({
      ...group,
      dues: group.dues.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              participantId: nextEntry.participantId,
              amount: nextEntry.amount,
              date: nextEntry.date || today(),
              memo: nextEntry.memo || '회비',
            }
          : entry,
      ),
    })
  }

  function updateIncome(id: string, nextEntry: { amount: number; date: string; memo: string }) {
    if (nextEntry.amount <= 0) return
    persist({
      ...group,
      incomes: group.incomes.map((entry) =>
        entry.id === id
          ? {
              ...entry,
              amount: nextEntry.amount,
              date: nextEntry.date || today(),
              memo: nextEntry.memo || '기타 수입',
            }
          : entry,
      ),
    })
  }

  function deleteExpense(id: string) {
    const entry = group.expenses.find((entry) => entry.id === id)
    const label = [entry?.memo, entry?.category, entry ? krw.format(entry.amount) : undefined].filter(Boolean).join(' · ')
    requestDeleteConfirmation(label || '사용내역', () => {
      persist({ ...group, expenses: group.expenses.filter((entry) => entry.id !== id) })
    })
  }

  function updateExpense(
    id: string,
    nextEntry: {
      payerName: string
      amount: number
      date: string
      category: string
      memo: string
      meetupId?: string
      splitParticipantIds?: string[]
    },
  ) {
    if (!nextEntry.payerName || nextEntry.amount <= 0 || !nextEntry.category) return
    if (activeParticipants.length === 0) return
    if (nextEntry.splitParticipantIds && nextEntry.splitParticipantIds.length === 0) return
    const meetupId = normalizeMeetupId(group.meetups, nextEntry.meetupId ?? '')
    const splitParticipantIds = normalizeExpenseSplitParticipantIds(
      nextEntry.splitParticipantIds ?? [],
      activeParticipants,
    )
    persist({
      ...group,
      expenses: group.expenses.map((entry) =>
        entry.id === id
          ? updateExpenseEntry(entry, {
              payerName: nextEntry.payerName,
              amount: nextEntry.amount,
              date: nextEntry.date || today(),
              category: nextEntry.category,
              memo: nextEntry.memo || nextEntry.category,
              meetupId,
              splitParticipantIds,
            })
          : entry,
      ),
    })
  }

  function deleteMeetup(id: string) {
    const meetup = group.meetups.find((record) => record.id === id)
    requestDeleteConfirmation(meetup?.title ?? '모임기록', () => {
      persist({ ...group, meetups: group.meetups.filter((record) => record.id !== id) })
    })
  }

  function updateMeetup(id: string, nextRecord: { title: string; date: string; place: string; memo: string }) {
    const title = nextRecord.title.trim()
    if (!title) return
    persist({
      ...group,
      meetups: group.meetups.map((record) =>
        record.id === id
          ? {
              ...record,
              title,
              date: nextRecord.date.trim(),
              place: nextRecord.place.trim(),
              memo: nextRecord.memo.trim(),
            }
          : record,
      ),
    })
  }

  return {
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
  }
}
