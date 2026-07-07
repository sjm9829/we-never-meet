import { pbkdf2Sync, randomBytes, timingSafeEqual } from 'node:crypto'
import { requestIp } from './httpUtils.mjs'

const ownerLoginAttempts = new Map()
const ownerLoginWindowMs = 10 * 60 * 1000
const ownerLoginMaxFailures = 8

export function ownerLoginAttemptKey(request, shareId, nicknameKey) {
  return `${requestIp(request)}:${shareId}:${nicknameKey}`
}

export function ownerLoginLimited(key) {
  const attempt = ownerLoginAttempts.get(key)
  if (!attempt) return false
  if (Date.now() - attempt.firstAt > ownerLoginWindowMs) {
    ownerLoginAttempts.delete(key)
    return false
  }
  return attempt.failures >= ownerLoginMaxFailures
}

export function recordOwnerLoginFailure(key) {
  const now = Date.now()
  const attempt = ownerLoginAttempts.get(key)
  if (!attempt || now - attempt.firstAt > ownerLoginWindowMs) {
    ownerLoginAttempts.set(key, { firstAt: now, failures: 1 })
    return
  }
  attempt.failures += 1
}

export function clearOwnerLoginAttempt(key) {
  ownerLoginAttempts.delete(key)
}

export function normalizeNickname(nickname) {
  return nickname.trim().toLocaleLowerCase('ko-KR')
}

export function validPassword(password) {
  return typeof password === 'string' && password.trim().length >= 4 && password.length <= 100
}

export function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return {
    salt,
    passwordHash: pbkdf2Sync(password, salt, 120_000, 32, 'sha256').toString('hex'),
  }
}

export function verifyPassword(password, authRow) {
  const { passwordHash } = hashPassword(password, authRow.salt)
  const left = Buffer.from(passwordHash, 'hex')
  const right = Buffer.from(authRow.password_hash, 'hex')
  return left.length === right.length && timingSafeEqual(left, right)
}
