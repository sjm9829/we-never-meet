import { useCallback } from 'react'
import { newId } from '../appState'
import type { GroupState, Participant } from '../groupTypes'

export function useAvailabilityActions({
  group,
  participant,
  persist,
}: {
  group: GroupState
  participant: Participant | undefined
  persist: (next: GroupState, actorParticipantId?: string) => void
}) {
  const toggleAvailability = useCallback(
    (date: string) => {
      if (!participant) return
      const existing = group.availability.find(
        (entry) => entry.date === date && entry.participantId === participant.id,
      )
      const availability = existing
        ? group.availability.filter((entry) => entry.id !== existing.id)
        : [...group.availability, { id: newId(), participantId: participant.id, date }]
      persist({ ...group, availability }, participant.id)
    },
    [group, participant, persist],
  )

  const setAvailabilityForDates = useCallback(
    (dates: string[], selected: boolean) => {
      if (!participant || dates.length === 0) return
      const targetDates = new Set(dates)
      const existingDates = new Set(
        group.availability
          .filter((entry) => entry.participantId === participant.id)
          .map((entry) => entry.date),
      )
      const hasChange = selected
        ? dates.some((date) => !existingDates.has(date))
        : dates.some((date) => existingDates.has(date))
      if (!hasChange) return

      const availability = selected
        ? [
            ...group.availability,
            ...dates
              .filter((date) => !existingDates.has(date))
              .map((date) => ({ id: newId(), participantId: participant.id, date })),
          ]
        : group.availability.filter(
            (entry) => entry.participantId !== participant.id || !targetDates.has(entry.date),
          )
      persist({ ...group, availability }, participant.id)
    },
    [group, participant, persist],
  )

  return {
    setAvailabilityForDates,
    toggleAvailability,
  }
}
