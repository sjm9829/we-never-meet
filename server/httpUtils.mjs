const maxJsonBytes = 512 * 1024

export function readJson(request) {
  return new Promise((resolve, reject) => {
    let raw = ''
    request.setEncoding('utf8')
    request.on('data', (chunk) => {
      raw += chunk
      if (raw.length > maxJsonBytes) {
        reject(new Error('request body too large'))
        request.destroy()
      }
    })
    request.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        reject(new Error('invalid json'))
      }
    })
    request.on('error', reject)
  })
}

export function sendJson(response, status, body) {
  const payload = JSON.stringify(body)
  response.writeHead(status, {
    'Cache-Control': 'no-cache',
    'Content-Length': String(Buffer.byteLength(payload)),
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Served-By': 'we-never-meet-api',
  })
  response.end(payload)
}

export function accessKeyFromRequest(request, url, body = {}) {
  const headerAccessKey = request.headers['x-wnm-access-key']
  return (
    (Array.isArray(headerAccessKey) ? headerAccessKey[0] : headerAccessKey) ??
    url.searchParams.get('accessKey') ??
    (typeof body.accessKey === 'string' ? body.accessKey : '')
  )
}

export function headerValue(request, name) {
  const value = request.headers[name]
  return Array.isArray(value) ? value[0] : value
}

export function requestIp(request) {
  const forwarded = headerValue(request, 'x-forwarded-for')
  return forwarded?.split(',')[0]?.trim() || request.socket.remoteAddress || 'unknown'
}
