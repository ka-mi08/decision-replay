import test from 'node:test'
import assert from 'node:assert/strict'
import { before, review, validate, lockVersion } from '../site/lib/review.mjs'

const sample = {
  day: '2026-03-06',
  price: 320,
  shares: 100,
  reason: '我认为 2025 年全年营收同比至少增长 45%',
  topic: 'revenue',
  origin: 'sample',
  threshold: 45,
}
const day2 = { ...sample, day: '2026-03-09', price: 315 }
const ids = (r) => r.sources.map((s) => s.id)

test('事前仅能见到当时材料，原文与行情链接也不能覆盖未来日期', () => {
  for (const d of [sample, day2]) {
    const pre = before(d.day)
    assert.equal(pre.base, 4186794650.06)
    assert.equal(pre.ytd, 3260860919.93)
    assert.equal(pre.yoy, 39.67)
    assert.deepEqual(ids(pre), ['A', 'B', 'D', 'E'])
    const end = d === sample ? '2026-03-05' : '2026-03-06'
    assert.equal(pre.bars.at(-1).day, end)
    assert.ok(pre.bars.every((b) => b.day < d.day))
    for (const s of pre.sources) {
      assert.ok(s.published < d.day)
      assert.ok(s.title && s.detail && s.url.startsWith('https://'))
      if (['D', 'E'].includes(s.id))
        assert.equal(new URL(s.url).searchParams.get('end'), end.replaceAll('-', ''))
    }
    assert.doesNotMatch(JSON.stringify(pre), /324\.64|4704\.5|1225002186|2026-03-10|44\.00|6028985966/)
  }
})

test('同一假设的结果与交易表现分别复算', async () => {
  const r = await review(sample)
  assert.equal(r.bars.length, 5)
  assert.deepEqual(ids(r), ['A', 'B', 'C', 'D', 'E'])
  assert.equal(r.bars.at(-1).day, '2026-03-11')
  assert.deepEqual(r.warnings, [])
  assert.equal(r.achieved, false)
  assert.equal(r.growth.toFixed(2), '44.00')
  assert.equal((r.need / 1e8).toFixed(2), '28.10')
  assert.equal((r.actual / 1e8).toFixed(2), '27.68')
  assert.equal((r.gap / 1e4).toFixed(2), '-4186.63')
  assert.equal(r.profit, 464)
  assert.deepEqual(
    [r.paper, r.stock, r.market, r.spread].map((x) => x.toFixed(4)),
    ['1.4500', '1.0867', '0.9454', '0.1413'],
  )
  const c = await review({ ...sample, threshold: 40 })
  assert.equal(c.achieved, true)
  assert.equal(c.paper, r.paper)
  assert.equal(c.profit, r.profit)
  assert.equal(c.spread, r.spread)
})

test('第二个决策日使用另一组收盘起点，成交价另算', async () => {
  const r = await review(day2)
  assert.deepEqual(r.warnings, [])
  assert.deepEqual(
    [r.stock, r.market, r.paper].map((v) => v.toFixed(6)),
    [324.64 / 316.77, 4704.5 / 4615.46, 324.64 / 315].map((v) => ((v - 1) * 100).toFixed(6)),
  )
  assert.equal(r.profit, 964)
})

test('不将没有原始记录、口径不同、无阈值或缺失理由视为已核验', async () => {
  for (const changes of [
    { origin: 'missing' },
    { topic: 'contract' },
    { topic: 'unknown' },
    { topic: 'momentum' },
    { reason: '  ' },
    { threshold: null },
  ]) {
    const r = await review({ ...sample, ...changes })
    assert.equal(r.achieved, null)
    assert.equal(r.need, null)
    assert.equal(r.gap, null)
    assert.equal(r.profit, 464)
    assert.ok(r.warnings.length)
  }
})

test('拒绝错误时间、非数值、负数、越界值和未知枚举', async () => {
  for (const changes of [
    { day: '2026-03-11' },
    { price: 0 },
    { price: NaN },
    { price: '320' },
    { price: 10.019 },
    { shares: 1.5 },
    { shares: 0 },
    { shares: Infinity },
    { threshold: 101 },
    { threshold: 2.5 },
    { threshold: '40' },
    { origin: 'fake' },
    { topic: 'x' },
    { reason: {} },
  ]) {
    const d = { ...sample, ...changes }
    assert.ok(validate(d))
    assert.throws(() => lockVersion(d))
    await assert.rejects(review(d))
  }
  assert.throws(() => before('2027-01-01'))
  assert.equal(validate(sample), '')
  assert.equal(validate({ ...sample, threshold: 0 }), '')
})

test('不按事后最高最低价拦截事前输入，揭晓后提示成交价有疑问', async () => {
  const d = { ...day2, price: 320 }
  assert.equal(validate(d), '')
  const r = await review(d)
  assert.match(r.warnings.join(' '), /区间/)
  assert.ok(r.stock != null && r.market != null)
})

test('新版本独立保留，改门槛或事后补记不能覆盖原始说法', () => {
  const note = { ...sample }
  const a = lockVersion(note)
  note.threshold = 40
  const b = lockVersion(note, a)
  assert.equal(a.length, 1)
  assert.equal(a[0].threshold, 45)
  assert.equal(a[0].retrospective, false)
  assert.equal(b.length, 2)
  assert.equal(b[1].threshold, 40)
  assert.equal(b[1].retrospective, true)
  assert.equal(b[1].version, 2)
  assert.equal(b[1].parent, 1)
  assert.equal(lockVersion({ ...sample, origin: 'memory' })[0].retrospective, true)
  assert.equal(lockVersion({ ...sample, origin: 'missing' })[0].retrospective, true)
})

test('缺失或冲突年报只阻断年报核验', async () => {
  for (const fault of ['missing', 'conflict']) {
    const r = await review(sample, fault)
    for (const key of ['achieved', 'actual', 'growth', 'gap']) assert.equal(r[key], null)
    assert.equal(r.profit, 464)
    assert.equal(ids(r).includes('C'), false)
    assert.ok(r.warnings.length)
  }
})

test('行情过期时不能沿用旧行情，年报仍可核验', async () => {
  const r = await review(sample, 'stale')
  assert.equal(r.achieved, false)
  for (const k of ['paper', 'stock', 'market', 'spread', 'profit']) assert.equal(r[k], null)
  assert.ok(r.warnings.length)
  assert.ok(r.bars.every((b) => b.day < sample.day))
})

test('缺基准时个股与假设结果仍保留', async () => {
  const r = await review(sample, 'index')
  assert.equal(r.achieved, false)
  assert.equal(r.profit, 464)
  assert.equal(r.spread, null)
  assert.equal(r.market, null)
  assert.ok(r.warnings.length)
  assert.ok(r.bars.every((b) => b.index === null))
  assert.equal(ids(r).includes('E'), false)
})

test('超时不产生任何事后结果，恢复不污染之前的状态', async () => {
  const pre = before(sample.day)
  const r = await review(sample, 'timeout')
  assert.deepEqual(r.sources, pre.sources)
  assert.deepEqual(r.bars, pre.bars)
  for (const k of ['achieved', 'growth', 'paper', 'profit', 'spread']) assert.equal(r[k], null)
  assert.match(r.warnings.join(' '), /超时/)
  const recovered = await review(sample)
  assert.equal(recovered.profit, 464)
  assert.deepEqual(before(sample.day), pre)
})

test('重复操作与调用方的修改不能污染数据集', async () => {
  const pre = before(sample.day)
  const a = await review(sample)
  a.bars[0].stock = 0
  a.sources[0].url = 'bad'
  const b = await review(sample)
  assert.deepEqual(before(sample.day), pre)
  assert.equal(b.bars[0].stock, 311.99)
  assert.equal(b.sources[0].url, pre.sources[0].url)
})

test('真实的事后模块加载失败可降级，不把缺失的行情当作零', async (t) => {
  const { mkdtemp, mkdir, copyFile, rm } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { pathToFileURL } = await import('node:url')
  const root = await mkdtemp(join(tmpdir(), 'review-no-after-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await mkdir(join(root, 'lib'))
  await mkdir(join(root, 'data'))
  // Deliberately omit after.mjs, just as a partial static deployment would.
  for (const file of ['lib/replay.mjs', 'lib/review.mjs', 'data/before.mjs']) {
    await copyFile(new URL('../site/' + file, import.meta.url), join(root, file))
  }
  const isolated = await import(pathToFileURL(join(root, 'lib/review.mjs')).href)
  const r = await isolated.review(sample)
  assert.deepEqual(r.sources, before(sample.day).sources)
  assert.match(r.warnings.join(' '), /加载失败/)
  assert.equal(r.achieved, null)
  assert.equal(r.paper, null)
  assert.equal(r.profit, null)
  assert.equal((r.need / 1e8).toFixed(2), '28.10')
})
