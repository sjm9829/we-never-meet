import { describe, it, expect } from 'vitest'
import { participantPasswordErrorLabel } from './remoteGroupApi'

describe('participantPasswordErrorLabel', () => {
  it('returns Korean message for owner access required', () => {
    expect(participantPasswordErrorLabel(new Error('owner access required'))).toBe(
      '모임장 권한을 다시 확인해주세요.',
    )
  })

  it('returns Korean message for nickname already in use', () => {
    expect(participantPasswordErrorLabel(new Error('nickname already in use'))).toBe(
      '이미 사용 중인 닉네임입니다.',
    )
  })

  it('returns Korean message for treasurer participant required', () => {
    expect(participantPasswordErrorLabel(new Error('treasurer participant required'))).toBe(
      '총무 입장 정보를 다시 확인해주세요.',
    )
  })

  it('returns Korean message for invalid nickname password', () => {
    expect(participantPasswordErrorLabel(new Error('invalid nickname password'))).toBe(
      '닉네임 비밀번호가 맞지 않습니다.',
    )
  })

  it('returns Korean message for owner credentials invalid', () => {
    expect(participantPasswordErrorLabel(new Error('owner credentials invalid'))).toBe(
      '모임 코드, 닉네임, 비밀번호를 확인해주세요.',
    )
  })

  it('returns default message for unknown raw string', () => {
    expect(participantPasswordErrorLabel('some unknown error')).toBe(
      '입장 정보를 확인하지 못했습니다.',
    )
  })
})
