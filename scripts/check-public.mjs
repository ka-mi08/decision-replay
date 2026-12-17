// One finite historical research example. No login, tokens, local user data or vendor history dump.
// This verifies the facts reported in the plan. Requires Node >=22 and pdftotext (Poppler).
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { baseReport, interimReport, earlierBars } from '../site/data/before.mjs'
import { annualReport, laterBars, priceRanges } from '../site/data/after.mjs'

const out = {
  checkedAt: new Date().toISOString(),
  period: ['2026-03-05', '2026-03-11'],
  disclosures: [],
  markets: [],
}
const days = ['05', '06', '09', '10', '11'].map((day) => '2026-03-' + day)
async function load(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(18000) })
  if (!response.ok) throw Error('HTTP ' + response.status)
  return Buffer.from(await response.arrayBuffer())
}
for (const [name, path, p, keys] of [
  ['2024 年报', '2025-02-25/1222627630', 6, ['营业收入', '4,186,794,650.06']],
  ['2025 三季报', '2025-10-23/1224724978', 2, ['营业收入', '3,260,860,919.93', '39.67%', '56.72%']],
  ['2025 年报', '2026-03-10/1225002186', 17, ['营业收入合计', '6,028,985,966.48', '44.00%']],
]) {
  const url = 'https://static.cninfo.com.cn/finalpage/' + path + '.PDF'
  const row = { name, url: url + '#page=' + p, keys }
  out.disclosures.push(row)
  try {
    const pdf = await load(url)
    assert.equal(pdf.subarray(0, 4).toString(), '%PDF')
    row.sha256 = createHash('sha256').update(pdf).digest('hex')
    const text = execFileSync('pdftotext', ['-layout', '-f', String(p), '-l', String(p), '-', '-'], {
      input: pdf,
      encoding: 'utf-8',
      timeout: 10000,
    })
    row.matchOnSameLine = text.split('\n').some((line) => keys.every((word) => line.includes(word)))
    const report = [baseReport, interimReport, annualReport][out.disclosures.length - 1]
    assert.equal(report.url, row.url)
    assert.equal(report.published, path.split('/')[0])
    assert.equal(report.value, Number(keys[1].replaceAll(',', '')))
    if (report.id === 'B') {
      assert.equal(report.yoy, Number.parseFloat(keys[2]))
      assert.equal(report.period, '2025-YTD-Q3')
    }
    row.matchesApp = true
    row.ok = row.matchOnSameLine
  } catch (e) {
    row.ok = false
    row.error = e.code === 'ENOENT' ? 'pdftotext not installed' : e.name
  }
}
for (const [symbol, sohu, tencent, first, last] of [
  ['300033.SZ', 'cn_300033', 'sz300033', 321.15, 324.64],
  ['000300.SH', 'zs_000300', 'sh000300', 4660.44, 4704.5],
]) {
  const url1 =
    'https://q.stock.sohu.com/hisHq?code=' +
    sohu +
    '&start=20260305&end=20260311&stat=1&order=A&period=d&rt=json'
  const url2 =
    'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=' + tencent + ',day,2026-03-05,2026-03-11,10,'
  const row = { symbol, urls: [url1, url2], fields: ['hq[][0,2]', 'day[][0,2]'] }
  out.markets.push(row)
  try {
    const a = JSON.parse((await load(url1)).toString())[0]
    const b = JSON.parse((await load(url2)).toString())
    assert.equal(a.status, 0)
    assert.equal(a.code, sohu)
    assert.equal(b.code, 0)
    const series = (items) => items.map((bar) => [bar[0], Number(bar[2])])
    const x = series(a.hq),
      y = series(b.data[tencent].day)
    assert.deepEqual(
      x.map((k) => k[0]),
      days,
    )
    assert.ok(x.every((k) => Number.isFinite(k[1]) && k[1] > 0))
    assert.deepEqual(x, y)
    assert.equal(x[1][1], first)
    assert.equal(x.at(-1)[1], last)
    const key = sohu.startsWith('cn_') ? 'stock' : 'index'
    assert.deepEqual(x, [...earlierBars, ...laterBars].map((bar) => [bar.day, bar[key]]))
    row.appClosesChecked = x.length
    if (key === 'stock') {
      for (const [day, range] of Object.entries(priceRanges)) {
        const bar = a.hq.find((b) => b[0] === day)
        assert.deepEqual(range, [Number(bar[5]), Number(bar[6])])
      }
      row.appDailyRangesChecked = Object.keys(priceRanges).length
    }
    row.identicalCloses = x.length
    row.returnPct = Number((100 * (last / first - 1)).toFixed(4))
    row.ok = true
  } catch (e) {
    row.ok = false
    row.error = e.name
  }
}
out.passed = [...out.disclosures, ...out.markets].every((x) => x.ok)
console.log(JSON.stringify(out, null, 2))
if (!out.passed) process.exitCode = 1
