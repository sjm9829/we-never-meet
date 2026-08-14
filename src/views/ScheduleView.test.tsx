import { describe, expect, it } from 'vitest'
import { selectRecommendedDates } from '../lib/scheduleRecommendations'

type Candidate = { date: string; availableMembers: number[] }

function candidate(date: string, count: number): Candidate {
  return { date, availableMembers: Array.from({ length: count }, (_, index) => index) }
}

describe('selectRecommendedDates', () => {
  it('returns an empty list when there are no candidates', () => {
    expect(selectRecommendedDates([])).toEqual([])
  })

  it('keeps the ranked top three when the highest count is not tied', () => {
    const ranked = [
      candidate('2026-07-04', 5),
      candidate('2026-07-11', 3),
      candidate('2026-07-18', 2),
      candidate('2026-07-25', 1),
    ]

    expect(selectRecommendedDates(ranked).map((entry) => entry.date)).toEqual([
      '2026-07-04',
      '2026-07-11',
      '2026-07-18',
    ])
  })

  it('fills remaining slots with lower-ranked dates when fewer than three dates tie at the top', () => {
    const ranked = [
      candidate('2026-07-04', 5),
      candidate('2026-07-05', 5),
      candidate('2026-07-11', 3),
      candidate('2026-07-18', 2),
    ]

    expect(selectRecommendedDates(ranked).map((entry) => entry.date)).toEqual([
      '2026-07-04',
      '2026-07-05',
      '2026-07-11',
    ])
  })

  it('includes every date tied at the highest count even beyond the three-item cap', () => {
    const ranked = [
      candidate('2026-07-04', 5),
      candidate('2026-07-05', 5),
      candidate('2026-07-06', 5),
      candidate('2026-07-07', 5),
      candidate('2026-07-08', 5),
      candidate('2026-07-11', 3),
    ]

    const selected = selectRecommendedDates(ranked)

    expect(selected.map((entry) => entry.date)).toEqual([
      '2026-07-04',
      '2026-07-05',
      '2026-07-06',
      '2026-07-07',
      '2026-07-08',
    ])
    expect(selected.every((entry) => entry.availableMembers.length === 5)).toBe(true)
  })

  it('drops lower-ranked dates entirely when the tie already exceeds the cap', () => {
    const ranked = [
      candidate('2026-07-04', 4),
      candidate('2026-07-05', 4),
      candidate('2026-07-06', 4),
      candidate('2026-07-07', 4),
      candidate('2026-07-11', 2),
    ]

    expect(selectRecommendedDates(ranked).map((entry) => entry.date)).toEqual([
      '2026-07-04',
      '2026-07-05',
      '2026-07-06',
      '2026-07-07',
    ])
  })
})
