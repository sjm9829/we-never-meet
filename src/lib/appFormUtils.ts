import type { ExpenseEntry, MeetupRecord } from '../groupTypes'

export function resetLedgerForm(form: HTMLFormElement, keepContinuous: boolean, keepValues: Record<string, string>) {
  form.reset()
  if (!keepContinuous) return

  Object.entries(keepValues).forEach(([name, value]) => {
    const field = form.elements.namedItem(name)
    if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement) field.value = value
  })
  const keepCheckbox = form.elements.namedItem('keepContinuous')
  if (keepCheckbox instanceof HTMLInputElement) keepCheckbox.checked = true
  const amountInput = form.elements.namedItem('amount')
  if (amountInput instanceof HTMLInputElement) amountInput.focus()
}

export function dueTargetFieldName(participantId: string) {
  return `dueTarget:${participantId}`
}

export function normalizeMeetupId(meetups: MeetupRecord[], meetupId: string) {
  return meetups.some((meetup) => meetup.id === meetupId) ? meetupId : undefined
}

export function updateExpenseEntry(
  entry: ExpenseEntry,
  nextEntry: {
    payerName: string
    amount: number
    date: string
    category: string
    memo: string
    meetupId?: string
    splitParticipantIds?: string[]
  },
): ExpenseEntry {
  const nextExpense: ExpenseEntry = {
    id: entry.id,
    payerName: nextEntry.payerName,
    amount: nextEntry.amount,
    date: nextEntry.date,
    category: nextEntry.category,
    memo: nextEntry.memo,
  }
  if (nextEntry.meetupId) nextExpense.meetupId = nextEntry.meetupId
  if (nextEntry.splitParticipantIds && nextEntry.splitParticipantIds.length > 0) {
    nextExpense.splitParticipantIds = [...nextEntry.splitParticipantIds]
  }
  return nextExpense
}
