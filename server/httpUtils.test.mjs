import { describe, it, expect, vi } from 'vitest'
import { EventEmitter } from 'events'
import { readJson, sendJson, accessKeyFromRequest, headerValue, requestIp } from './httpUtils.mjs'

// --- Helpers ---

function createFakeRequest(body = '', headers = {}, ip = '127.0.0.1') {
  const req = new EventEmitter()
  req.headers = headers
  req.socket = { remoteAddress: ip }
  req.setEncoding = vi.fn()
  req.destroy = vi.fn()

  // Simulate data and end events
  if (body) {
    process.nextTick(() => {
      req.emit('data', body)
      req.emit('end')
    })
  } else {
    process.nextTick(() => {
      req.emit('end')
    })
  }

  return req
}

function createFakeResponse() {
  const res = new EventEmitter()
  res.writeHead = vi.fn()
  res.end = vi.fn()
  return res
}

// --- Tests ---

describe('readJson', () => {
  it('resolves {} for empty body', async () => {
    const req = createFakeRequest('')
    const result = await readJson(req)
    expect(result).toEqual({})
  })

  it('parses valid JSON', async () => {
    const req = createFakeRequest('{"key": "value"}')
    const result = await readJson(req)
    expect(result).toEqual({ key: 'value' })
  })

  it('rejects invalid JSON with "invalid json"', async () => {
    const req = createFakeRequest('{invalid}')
    await expect(readJson(req)).rejects.toThrow('invalid json')
  })

  it('rejects oversized body with "request body too large" and calls request.destroy()', async () => {
    const largeBody = 'x'.repeat(512 * 1024 + 1)
    const req = createFakeRequest(largeBody)
    await expect(readJson(req)).rejects.toThrow('request body too large')
    expect(req.destroy).toHaveBeenCalled()
  })
})

describe('sendJson', () => {
  it('writes JSON response headers and ends with payload', async () => {
    const res = createFakeResponse()
    const body = { message: 'hello' }
    sendJson(res, 200, body)

    expect(res.writeHead).toHaveBeenCalledWith(200, expect.objectContaining({
      'Cache-Control': 'no-cache',
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'X-Served-By': 'we-never-meet-api',
    }))

    expect(res.end).toHaveBeenCalledWith(JSON.stringify(body))
  })
})

describe('accessKeyFromRequest', () => {
  it('prefers x-wnm-access-key header', () => {
    const req = createFakeRequest('', { 'x-wnm-access-key': 'header-key' })
    const url = new URL('http://example.com')
    expect(accessKeyFromRequest(req, url, {})).toBe('header-key')
  })

  it('prefers first array header value', () => {
    const req = createFakeRequest('', { 'x-wnm-access-key': ['first', 'second'] })
    const url = new URL('http://example.com')
    expect(accessKeyFromRequest(req, url, {})).toBe('first')
  })

  it('falls back to URL accessKey', () => {
    const req = createFakeRequest('', {})
    const url = new URL('http://example.com?accessKey=url-key')
    expect(accessKeyFromRequest(req, url, {})).toBe('url-key')
  })

  it('falls back to body accessKey', () => {
    const req = createFakeRequest('', {})
    const url = new URL('http://example.com')
    expect(accessKeyFromRequest(req, url, { accessKey: 'body-key' })).toBe('body-key')
  })

  it('returns empty string when no accessKey is provided', () => {
    const req = createFakeRequest('', {})
    const url = new URL('http://example.com')
    expect(accessKeyFromRequest(req, url, {})).toBe('')
  })
})

describe('headerValue', () => {
  it('returns first array header value', () => {
    const req = createFakeRequest('', { 'x-custom': ['first', 'second'] })
    expect(headerValue(req, 'x-custom')).toBe('first')
  })

  it('returns scalar header value', () => {
    const req = createFakeRequest('', { 'x-custom': 'scalar' })
    expect(headerValue(req, 'x-custom')).toBe('scalar')
  })
})

describe('requestIp', () => {
  it('uses first x-forwarded-for', () => {
    const req = createFakeRequest('', { 'x-forwarded-for': '1.2.3.4, 5.6.7.8' })
    expect(requestIp(req)).toBe('1.2.3.4')
  })

  it('falls back to socket remote address', () => {
    const req = createFakeRequest('', {}, '10.0.0.1')
    expect(requestIp(req)).toBe('10.0.0.1')
  })

  it('returns unknown when no IP info is available', () => {
    const req = createFakeRequest('', {}, 'unknown')
    req.socket = { remoteAddress: undefined }
    expect(requestIp(req)).toBe('unknown')
  })
})
