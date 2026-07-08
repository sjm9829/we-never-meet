import { useState } from 'react'
import { currentMonth, isMonth, shiftMonth } from '../lib/calendarUtils'
import type { HomeDraft } from '../views/HomeScreen'

export function useHomeDraft() {
  const [homeDraft, setHomeDraft] = useState<HomeDraft>({
    month: currentMonth(),
    nickname: '',
    password: '',
    availability: [],
  })

  function changeHomeMonth(month: string) {
    if (!isMonth(month)) return
    setHomeDraft((draft) => ({ ...draft, month }))
  }

  function moveHomeMonth(offset: number) {
    setHomeDraft((draft) => ({ ...draft, month: shiftMonth(draft.month, offset) }))
  }

  function changeHomeNickname(nickname: string) {
    setHomeDraft((draft) => ({ ...draft, nickname }))
  }

  function changeHomePassword(password: string) {
    setHomeDraft((draft) => ({ ...draft, password }))
  }

  function toggleHomeAvailability(date: string) {
    setHomeDraft((draft) => {
      const availability = draft.availability.includes(date)
        ? draft.availability.filter((candidate) => candidate !== date)
        : [...draft.availability, date]
      return { ...draft, availability }
    })
  }

  return {
    changeHomeMonth,
    changeHomeNickname,
    changeHomePassword,
    homeDraft,
    moveHomeMonth,
    toggleHomeAvailability,
  }
}
