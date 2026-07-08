import { describe, expect, it } from 'vitest'
import { buildCalendarCells, monthsBetween, shiftMonth } from './calendarUtils'

describe('calendar and month helpers', () => {
  describe('buildCalendarCells', () => {
    it('includes full Sunday-Saturday grid with padding for April 2026', () => {
      const cells = buildCalendarCells('2026-04')
      expect(cells.length).toBeGreaterThan(0)

      expect(cells[0].weekday).toBe(0)
      expect(cells[cells.length - 1].weekday).toBe(6)

      const currentMonthCells = cells.filter((cell) => cell.isCurrentMonth)
      expect(currentMonthCells.length).toBe(30)

      const aprDates = currentMonthCells.map((cell) => cell.date)
      expect(aprDates[0]).toBe('2026-04-01')
      expect(aprDates[29]).toBe('2026-04-30')

      const marCells = cells.filter((cell) => cell.date.startsWith('2026-03'))
      const mayCells = cells.filter((cell) => cell.date.startsWith('2026-05'))

      expect(marCells.length).toBeGreaterThan(0)
      expect(mayCells.length).toBeGreaterThan(0)

      marCells.forEach((cell) => expect(cell.isCurrentMonth).toBe(false))
      mayCells.forEach((cell) => expect(cell.isCurrentMonth).toBe(false))
    })
  })

  describe('shiftMonth', () => {
    it('shifts forward within same year', () => {
      expect(shiftMonth('2026-01', 1)).toBe('2026-02')
      expect(shiftMonth('2026-06', 3)).toBe('2026-09')
    })

    it('shifts backward within same year', () => {
      expect(shiftMonth('2026-12', -1)).toBe('2026-11')
      expect(shiftMonth('2026-06', -3)).toBe('2026-03')
    })

    it('crosses year boundary forward', () => {
      expect(shiftMonth('2026-11', 2)).toBe('2027-01')
      expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    })

    it('crosses year boundary backward', () => {
      expect(shiftMonth('2026-02', -2)).toBe('2025-12')
      expect(shiftMonth('2026-01', -1)).toBe('2025-12')
    })

    it('handles zero offset', () => {
      expect(shiftMonth('2026-06', 0)).toBe('2026-06')
    })
  })

  describe('monthsBetween', () => {
    it('returns inclusive months', () => {
      const months = monthsBetween('2026-01', '2026-03')
      expect(months).toEqual(['2026-01', '2026-02', '2026-03'])
    })

    it('returns single month for same start and end', () => {
      const months = monthsBetween('2026-06', '2026-06')
      expect(months).toEqual(['2026-06'])
    })

    it('returns [] for reversed ranges', () => {
      const months = monthsBetween('2026-06', '2026-01')
      expect(months).toEqual([])
    })

    it('returns [] for invalid inputs', () => {
      expect(monthsBetween('invalid', '2026-01')).toEqual([])
      expect(monthsBetween('2026-01', 'invalid')).toEqual([])
      expect(monthsBetween('', '')).toEqual([])
    })

    it('returns [] for ranges over 36 months', () => {
      const months = monthsBetween('2026-01', '2029-02')
      expect(months).toEqual([])
    })

    it('crosses year boundary', () => {
      const months = monthsBetween('2026-11', '2027-02')
      expect(months).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
    })
  })
})
