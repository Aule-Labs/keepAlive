const USER_AGENT = 'keepalive-render (+https://github.com/Aule-Labs/keepAlive)'

/**
 * Ping a URL once. Never throws: network failures come back as { ok: false }.
 * @returns {Promise<{ok: boolean, status: number|null, ms: number, error?: string}>}
 */
export async function ping(url, { timeoutMs = 30_000 } = {}) {
  const started = Date.now()
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)

  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'user-agent': USER_AGENT,
        accept: '*/*',
        'cache-control': 'no-cache',
      },
    })

    // Drain the body so the connection closes cleanly and the server logs a full request.
    await response.arrayBuffer().catch(() => {})

    return { ok: response.ok, status: response.status, ms: Date.now() - started }
  } catch (error) {
    return {
      ok: false,
      status: null,
      ms: Date.now() - started,
      error: describeError(error, timeoutMs),
    }
  } finally {
    clearTimeout(timer)
  }
}

function describeError(error, timeoutMs) {
  if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
    return `timed out after ${Math.round(timeoutMs / 1000)}s`
  }

  const cause = error?.cause?.code || error?.cause?.message
  const code = error?.code

  if (code === 'ENOTFOUND' || cause === 'ENOTFOUND') return 'DNS lookup failed'
  if (code === 'ECONNREFUSED' || cause === 'ECONNREFUSED') return 'connection refused'
  if (code === 'ECONNRESET' || cause === 'ECONNRESET') return 'connection reset'

  return error?.cause?.message || error?.message || 'request failed'
}
