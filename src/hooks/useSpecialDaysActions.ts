import { useCallback, useState } from 'react'
import { newId } from '../appState'
import type { GroupState } from '../groupTypes'
import type { SpecialDayDraft } from '../views/ScheduleView'

const emptySpecialDayDraft: SpecialDayDraft = {
  date: '',
  title: '',
  place: '',
  memo: '',
  repeatsYearly: true,
}

export function useSpecialDaysActions({
  group,
  persist,
  requestDeleteConfirmation,
}: {
  group: GroupState
  persist: (next: GroupState, actorParticipantId?: string) => void
  requestDeleteConfirmation: (label: string, onConfirm: () => void) => void
}) {
  const [specialDayDraft, setSpecialDayDraft] = useState<SpecialDayDraft>(emptySpecialDayDraft)

  const resetSpecialDayDraft = useCallback(() => {
    setSpecialDayDraft(emptySpecialDayDraft)
  }, [])

  const changeSpecialDayDraft = useCallback((field: keyof SpecialDayDraft, value: string | boolean) => {
    setSpecialDayDraft((draft) => ({ ...draft, [field]: value }))
  }, [])

  const addSpecialDay = useCallback(() => {
    const date = specialDayDraft.date.trim()
    const title = specialDayDraft.title.trim()
    const place = specialDayDraft.place.trim()
    const memo = specialDayDraft.memo.trim()
    if (!date || !title) return

    persist({
      ...group,
      specialDays: [
        {
          id: newId(),
          date,
          title,
          place,
          memo,
          repeatsYearly: specialDayDraft.repeatsYearly,
        },
        ...group.specialDays,
      ],
    })
    resetSpecialDayDraft()
  }, [group, persist, resetSpecialDayDraft, specialDayDraft])

  const deleteSpecialDay = useCallback(
    (id: string) => {
      const specialDay = group.specialDays.find((entry) => entry.id === id)
      requestDeleteConfirmation(specialDay?.title ?? '기념일', () => {
        persist({ ...group, specialDays: group.specialDays.filter((specialDay) => specialDay.id !== id) })
      })
    },
    [group, persist, requestDeleteConfirmation],
  )

  const updateSpecialDay = useCallback(
    (
      id: string,
      nextEntry: { date: string; title: string; place: string; memo: string; repeatsYearly: boolean },
    ) => {
      const date = nextEntry.date.trim()
      const title = nextEntry.title.trim()
      const place = nextEntry.place.trim()
      const memo = nextEntry.memo.trim()
      if (!date || !title) return false
      persist({
        ...group,
        specialDays: group.specialDays.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                date,
                title,
                place,
                memo,
                repeatsYearly: nextEntry.repeatsYearly,
              }
            : entry,
        ),
      })
      return true
    },
    [group, persist],
  )

  return {
    addSpecialDay,
    changeSpecialDayDraft,
    deleteSpecialDay,
    resetSpecialDayDraft,
    specialDayDraft,
    updateSpecialDay,
  }
}
