import { createReadStream, statSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'

const mimeTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

const noStoreCacheHeader = 'no-store, no-cache, must-revalidate, max-age=0'

function resolveRequestPath(distDir, url) {
  const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname)
  const normalized = normalize(pathname).replace(/^(\.\.[/\\])+/, '')
  const candidate = resolve(distDir, `.${normalized}`)
  if (!candidate.startsWith(distDir)) return null
  return candidate
}

async function pickFile(distDir, url) {
  const requested = resolveRequestPath(distDir, url)
  if (!requested) return null

  try {
    const stats = await stat(requested)
    if (stats.isFile()) return requested
    if (stats.isDirectory()) {
      const indexFile = join(requested, 'index.html')
      if (statSync(indexFile).isFile()) return indexFile
    }
  } catch {
    if (requested.startsWith(join(distDir, 'assets'))) return null
    return join(distDir, 'index.html')
  }

  return join(distDir, 'index.html')
}

function cacheHeader() {
  return noStoreCacheHeader
}

export async function serveStaticFile(request, response, { distDir }) {
  if (!request.url || (request.method !== 'GET' && request.method !== 'HEAD')) {
    response.writeHead(405)
    response.end()
    return
  }

  const filePath = await pickFile(distDir, request.url)
  if (!filePath) {
    response.writeHead(404, {
      'Cache-Control': noStoreCacheHeader,
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'X-Served-By': 'we-never-meet-static',
    })
    response.end('Not found')
    return
  }

  try {
    const stats = await stat(filePath)
    const headers = {
      'Cache-Control': cacheHeader(filePath),
      'Content-Length': String(stats.size),
      'Content-Type': mimeTypes[extname(filePath)] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'X-Served-By': 'we-never-meet-static',
    }
    response.writeHead(200, headers)
    if (request.method === 'HEAD') {
      response.end()
      return
    }
    createReadStream(filePath).pipe(response)
  } catch {
    response.writeHead(404, {
      'Cache-Control': noStoreCacheHeader,
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'X-Served-By': 'we-never-meet-static',
    })
    response.end('Not found')
  }
}
