import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import {
  ownerLoginAttemptKey,
  ownerLoginLimited,
  recordOwnerLoginFailure,
  clearOwnerLoginAttempt,
  normalizeNickname,
  validPassword,
  hashPassword,
  verifyPassword,
} from './authUtils.mjs'

// Mock httpUtils.mjs to avoid network dependencies in tests
vi.mock('./httpUtils.mjs', () => ({
  requestIp: (req) => req.ip || '127.0.0.1',
}))

describe('ownerLoginAttemptKey', () => {
  it('uses request IP, share id, and nickname key', () => {
    const req = { ip: '192.168.1.1' }
    const shareId = 'share123'
    const nicknameKey = 'nick456'
    const key = ownerLoginAttemptKey(req, shareId, nicknameKey)
    expect(key).toBe('192.168.1.1:share123:nick456')
  })

  it('uses default IP if request has no ip', () => {
    const req = {}
    const shareId = 'share123'
    const nicknameKey = 'nick456'
    const key = ownerLoginAttemptKey(req, shareId, nicknameKey)
    expect(key).toBe('127.0.0.1:share123:nick456')
  })
})

describe('ownerLoginLimited, recordOwnerLoginFailure, clearOwnerLoginAttempt', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('enforces 8 failures in a 10 minute window', () => {
    const key = 'testKey-1'
    for (let i = 0; i < 7; i++) {
      recordOwnerLoginFailure(key)
      expect(ownerLoginLimited(key)).toBe(false)
    }
    recordOwnerLoginFailure(key)
    expect(ownerLoginLimited(key)).toBe(true)
    clearOwnerLoginAttempt(key)
  })

  it('resets after the window using fake timers', () => {
    vi.useFakeTimers()
    const key = 'testKey-2'
    for (let i = 0; i < 8; i++) {
      recordOwnerLoginFailure(key)
    }
    expect(ownerLoginLimited(key)).toBe(true)

    // Advance time by 10 minutes + 1 ms
    vi.advanceTimersByTime(10 * 60 * 1000 + 1)
    expect(ownerLoginLimited(key)).toBe(false)
    clearOwnerLoginAttempt(key)
  })

  it('clears attempt with clearOwnerLoginAttempt', () => {
    const key = 'testKey-3'
    recordOwnerLoginFailure(key)
    expect(ownerLoginLimited(key)).toBe(false)
    clearOwnerLoginAttempt(key)
    expect(ownerLoginLimited(key)).toBe(false)
  })
})

describe('normalizeNickname', () => {
  it('trims and lowercases with Korean locale', () => {
    expect(normalizeNickname('  Test  ')).toBe('test')
    expect(normalizeNickname('TEST')).toBe('test')
    expect(normalizeNickname('  TEST  ')).toBe('test')
  })

  it('handles Korean characters', () => {
    expect(normalizeNickname('  안녕하세요  ')).toBe('안녕하세요')
  })
})

describe('validPassword', () => {
  it('accepts 4+ chars up to 100', () => {
    expect(validPassword('abcd')).toBe(true)
    expect(validPassword('a'.repeat(100))).toBe(true)
  })

  it('rejects short passwords', () => {
    expect(validPassword('abc')).toBe(false)
    expect(validPassword('')).toBe(false)
  })

  it('rejects blank/non-string/too long', () => {
    expect(validPassword('   ')).toBe(false)
    expect(validPassword(1234)).toBe(false)
    expect(validPassword(null)).toBe(false)
    expect(validPassword('a'.repeat(101))).toBe(false)
  })
})

describe('hashPassword', () => {
  it('is deterministic with a provided salt', () => {
    const salt = 'abcdef1234567890'
    const hash1 = hashPassword('password', salt)
    const hash2 = hashPassword('password', salt)
    expect(hash1).toEqual(hash2)
    expect(hash1.salt).toBe(salt)
    expect(typeof hash1.passwordHash).toBe('string')
  })

  it('returns salt plus hex passwordHash', () => {
    const salt = 'abcdef1234567890'
    const result = hashPassword('password', salt)
    expect(result.salt).toBe(salt)
    expect(result.passwordHash).toMatch(/^[0-9a-f]+$/)
  })
})

describe('verifyPassword', () => {
  it('returns true for a matching password', () => {
    const salt = 'abcdef1234567890'
    const { passwordHash } = hashPassword('password', salt)
    const authRow = { salt, password_hash: passwordHash }
    expect(verifyPassword('password', authRow)).toBe(true)
  })

  it('returns false for a non-matching password', () => {
    const salt = 'abcdef1234567890'
    const { passwordHash } = hashPassword('password', salt)
    const authRow = { salt, password_hash: passwordHash }
    expect(verifyPassword('wrongpassword', authRow)).toBe(false)
  })

  it('returns false for hash length mismatch', () => {
    const salt = 'abcdef1234567890'
    const { passwordHash } = hashPassword('password', salt)
    const authRow = { salt, password_hash: 'short' }
    expect(verifyPassword('password', authRow)).toBe(false)
  })
})
