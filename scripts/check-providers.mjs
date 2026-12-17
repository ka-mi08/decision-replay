// Node 22+. By default no credentials are read or sent. No raw replies, headers or keys are logged.
const useKeys = process.argv.includes('--with-keys')
const fk = useKeys ? process.env.FUYAO_API_KEY?.trim() : ''
const ik = useKeys ? process.env.IFIND_MCP_KEY?.trim() : ''
const pause = () => new Promise((resolve) => setTimeout(resolve, 600))
const out = {
  time: new Date().toISOString(),
  timezone: 'UTC',
  fuyaoKeyUsed: !!fk,
  iFinDKeyUsed: !!ik,
  results: [],
}
const quotes = {
  interval: '1d',
  start: Date.parse('2026-03-05T00:00:00+08:00'),
  end: Date.parse('2026-03-11T23:59:59+08:00'),
}
const routes = [
  [
    '/api/a-share/prices/historical',
    { thscode: '300033.SZ', ...quotes, adjust: 'none' },
    'item',
    ['date_ms', 'close_price'],
  ],
  [
    '/api/a-share-index/prices/historical',
    { thscode: '000300.SH', ...quotes },
    'item',
    ['date_ms', 'close_price'],
  ],
  [
    '/api/a-share/calendar/trading-days',
    { start_date: '20260305', end_date: '20260311' },
    'item',
    ['date', 'date_ms'],
  ],
  [
    '/api/news/notice/list',
    { thscode: '300033.SZ', ctime: '0', limit: 3, classify: 'all' },
    'items',
    ['seq', 'title', 'pc_url', 'date'],
  ],
  [
    '/api/news/stock/timeline-list',
    { thscode: '300033.SZ', offset: 'first', size: 3 },
    'items',
    ['id', 'title', 'publish_time_ms', 'jump_url'],
  ],
]
async function check(url, init, tag, action) {
  const row = { url, action }
  out.results.push(row)
  const started = Date.now()
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(12000), redirect: 'error' })
    row.http = res.status
    const raw = await res.text()
    let json
    try {
      json = JSON.parse(raw)
    } catch {
      for (const line of raw.split(/\r?\n/)) {
        if (!line.startsWith('data:')) continue
        try {
          const x = JSON.parse(line.slice(5))
          if ('id' in x) json = x
        } catch {}
      }
    }
    const code = tag === 'rest' ? json?.code : json?.error?.code
    if (typeof code === 'number') row.code = code
    if (!fk && json?.message === 'Missing X-api-key') row.reason = 'Missing X-api-key'
    if (code === -32001) row.reason = 'Gateway authentication failed'
    const ok =
      res.ok &&
      (tag === 'rest'
        ? code === 0
        : !json?.error && (action === 'notifications/initialized' || !!json?.result))
    row.status = ok
      ? 'response_ok'
      : [401, 403].includes(res.status) || [2001, 2003, -32001].includes(code)
        ? 'auth_blocked'
        : [429, 4001].includes(code) || res.status === 429
          ? 'limited'
          : 'failed'
    return { ok, json, row, id: res.headers.get('mcp-session-id') }
  } catch (err) {
    row.status = err.name === 'TimeoutError' ? 'timeout' : 'connection_error'
    return { ok: false, row }
  } finally {
    row.ms = Date.now() - started
  }
}
for (const [path, params, bucket, fields] of routes) {
  const url = 'https://fuyao.aicubes.cn' + path + '?' + new URLSearchParams(params)
  const { row, ok, json } = await check(url, { headers: fk ? { 'X-api-key': fk } : {} }, 'rest', 'GET')
  if (ok) {
    const rows = json?.data?.[bucket]
    row.count = Array.isArray(rows) ? rows.length : null
    row.status = !Array.isArray(rows)
      ? 'wrong_shape'
      : !rows.length
        ? 'empty'
        : rows.every((r) => fields.every((k) => r?.[k] != null && r[k] !== ''))
          ? 'nonempty_fields_present'
          : 'fields_missing'
  }
  await pause()
}
async function probeMcp(service, tool, args) {
  const url = 'https://api-mcp.51ifind.com:8643/ds-mcp-servers/hexin-ifind-ds-' + service + '-mcp'
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' }
  if (ik) headers.Authorization = ik
  const post = (method, params, id) =>
    check(
      url,
      { method: 'POST', headers, body: JSON.stringify({ jsonrpc: '2.0', method, params, id }) },
      'mcp',
      method === 'tools/call' ? tool : method,
    )
  const init = await post(
    'initialize',
    {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 'review-check', version: '1.0' },
    },
    1,
  )
  if (!init.ok) return
  if (!init.id) {
    init.row.status = 'no_session'
    return
  }
  headers['Mcp-Session-Id'] = init.id
  await pause()
  if (!(await post('notifications/initialized')).ok) return
  await pause()
  const list = await post('tools/list', {}, 2)
  if (!list.ok) return
  list.row.toolFound = !!list.json.result.tools?.some((x) => x.name === tool)
  if (!list.row.toolFound) {
    list.row.status = 'tool_missing'
    return
  }
  await pause()
  const called = await post('tools/call', { name: tool, arguments: args }, 3)
  if (called.ok) {
    const v = called.json.result
    called.row.status = v.isError
      ? 'tool_error'
      : v.content?.some((x) => x.text?.trim()) || v.structuredContent
        ? 'payload_needs_manual_review'
        : 'empty'
  }
}
await probeMcp('news', 'search_notice', {
  query: '同花顺 300033 2025 年年度报告 营业收入',
  time_start: '2026-03-05',
  time_end: '2026-03-11',
  size: 3,
})
await pause()
await probeMcp('stock', 'get_stock_performance', {
  query: '同花顺300033在2026年3月5日至3月11日的每日不复权收盘价',
})
console.log(JSON.stringify(out, null, 2))
if (
  out.results.some(
    (x) => !['response_ok', 'nonempty_fields_present', 'payload_needs_manual_review'].includes(x.status),
  )
)
  process.exitCode = 2
