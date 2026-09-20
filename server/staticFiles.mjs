import { createReadStream, readFileSync, statSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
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

// Compressible text types (woff2/woff/png/webp are already compressed).
const compressible = new Set(['.css', '.html', '.js', '.json', '.map', '.svg', '.txt'])

const noStoreCacheHeader = 'no-store, no-cache, must-revalidate, max-age=0'
// Vite hashes the file names under assets/, so those are content-addressed.
const hashedAssetCacheHeader = 'public, max-age=31536000, immutable'

function resolveRequestPath(distDir, url) {
  const pathname = decodeURIComponent(new URL(url, 'http://localhost').pathname)
  const normalized = normalize(pathname).replace(/^(\.\.?[/\\])+/, '')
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

// assets/<name>-<hash>.<ext> is content-addressed -> immutable long cache.
function cacheHeader(filePath, distDir) {
  const rel = filePath.startsWith(distDir) ? filePath.slice(distDir.length + 1) : filePath
  if (rel.startsWith('assets') && /-[0-9A-Za-z_]{6,}\.\w+$/.test(rel)) {
    return hashedAssetCacheHeader
  }
  return noStoreCacheHeader
}

function encodeBody(filePath, request) {
  const accept = String(request.headers?.['accept-encoding'] ?? '').toLowerCase()
  const ext = extname(filePath).toLowerCase()
  if (!compressible.has(ext) || !accept.includes('gzip')) return null
  try {
    return gzipSync(readFileSync(filePath), { level: 9 })
  } catch {
    return null
  }
}

function notFound(response) {
  response.writeHead(404, {
    'Cache-Control': noStoreCacheHeader,
    'Content-Type': 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Served-By': 'we-never-meet-static',
  })
  response.end('Not found')
}

export async function serveStaticFile(request, response, { distDir }) {
  if (!request.url || (request.method !== 'GET' && request.method !== 'HEAD')) {
    response.writeHead(405)
    response.end()
    return
  }

  const filePath = await pickFile(distDir, request.url)
  if (!filePath) {
    notFound(response)
    return
  }

  try {
    const stats = await stat(filePath)
    const gzipped = encodeBody(filePath, request)
    const headers = {
      'Cache-Control': cacheHeader(filePath, distDir),
      'Content-Length': String(gzipped ? gzipped.length : stats.size),
      'Content-Type': mimeTypes[extname(filePath)] ?? 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'X-Served-By': 'we-never-meet-static',
    }
    if (gzipped) headers['Content-Encoding'] = 'gzip'
    response.writeHead(200, headers)
    if (request.method === 'HEAD') {
      response.end()
      return
    }
    if (gzipped) {
      response.end(gzipped)
      return
    }
    createReadStream(filePath).pipe(response)
  } catch {
    notFound(response)
  }
}
