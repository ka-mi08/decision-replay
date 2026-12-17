import test from 'node:test'
import assert from 'node:assert/strict'
import { phase, packBefore, hurdle, evaluate, compareReturns } from '../site/lib/replay.mjs'
const t = '2026-03-06T14:30:00+08:00'
const event = (published, kind = 'filing') => ({ published, kind, quality: 'verified' })
const a = 4186794650.06,
  b = 3260860919.93,
  c = 6028985966.48
test('18 点公告在当天 14:30 属事后，下一交易日可知', () => {
  const n = event('2026-03-06T18:00:00+08:00')
  assert.equal(phase(n, t), 'after')
  assert.equal(phase(n, '2026-03-09T10:00:00+08:00'), 'before')
})
test('同日只知日期、同秒、无时区、未知、日期非法均待核', () => {
  for (const p of ['2026-03-06', t, '2026-03-06T09:00:00', null, '2026-02-30'])
    assert.equal(phase(event(p), t), 'pending')
})
test('跨 UTC 日期按上海自然日判断', () =>
  assert.equal(phase(event('2026-03-06'), '2026-03-06T19:00:00Z'), 'before'))
test('决策日盘中不使用收盘价', () => assert.equal(phase(event('2026-03-06', 'daily'), t), 'after'))
test('过期或有争议的数据不参与事前分析', () => {
  for (const quality of ['stale', 'conflict', 'unknown', 'failed'])
    assert.equal(phase({ ...event('2025-10-23'), quality }, t), 'pending')
})
test('改变事后涨跌与公告值，事前输入逐字不变，去掉额外字段', () => {
  const pre = { ...event('2025-10-23'), id: 'q3', value: 39.67, note: '后续披露 44%' }
  const run = (x) =>
    packBefore(
      [pre, { ...event('2026-03-10'), value: x }, { ...event('2026-03-06', 'daily'), value: x }],
      t,
    )
  assert.deepEqual(run(44), run(-8))
  assert.equal(run(44).length, 1)
  assert.ok(!('note' in run(44)[0]))
})
test('全年45%隐含第四季度门槛28.10亿元，实际27.68亿元，差约4186.63万元', () => {
  assert.equal((hurdle(a, b, 45) / 1e8).toFixed(2), '28.10')
  const x = evaluate(a, b, c, 45)
  assert.equal(x.achieved, false)
  assert.equal((x.actual / 1e8).toFixed(2), '27.68')
  assert.equal((x.gap / 1e4).toFixed(2), '-4186.63')
})
test('同一份年报对40%和45%两个假设给出不同核验结果', () => {
  assert.equal(evaluate(a, b, c, 40).achieved, true)
  assert.equal(evaluate(a, b, c, 45).achieved, false)
})
test('缺失值或非法输入不当作零', () => {
  for (const invalid of [null, NaN, '45', -1, 101, undefined]) assert.equal(hurdle(a, b, invalid), null)
  assert.equal(evaluate(a, b, null, 40), null)
  assert.equal(hurdle(0, b, 45), null)
})
test('模拟成交价收益、个股及基准同窗价格变化单独计算', () => {
  const x = compareReturns(320, 321.15, 324.64, 4660.44, 4704.5)
  assert.deepEqual(
    Object.values(x).map((v) => v.toFixed(4)),
    ['1.4500', '1.0867', '0.9454', '0.1413'],
  )
})
test('基准缺失时保留个股，隐藏相对值', () => {
  const x = compareReturns(320, 321.15, 324.64, null, 4704.5)
  assert.equal(x.gap, null)
  assert.ok(x.stock > 0)
})

test('禁止把无效日历时间自动修正到其他日期', () => {
  for (const date of ['2026-02-30T11:00:00+08:00', '2026-03-01T24:00:00+08:00', '2025-02-29T09:00Z']) {
    assert.equal(phase(event(date), t), 'pending')
    assert.equal(phase(event('2024-02-29'), date), 'pending')
  }
  assert.equal(phase(event('2024-02-29T08:15Z'), t), 'before')
})

test('没有超过 10% 的浮点尾差也应满足至少 10% 的条件', () => {
  assert.equal(hurdle(100, 83, 10), 27)
  assert.deepEqual(evaluate(100, 83, 110, 10), { achieved: true, actual: 27, growth: 10, gap: 0 })
  assert.equal(evaluate(100, 83, 109.99, 10).achieved, false)
  assert.equal(evaluate(100, 83, 110.01, 10).achieved, true)
})

test('增长门槛精确到百分比的小数点后两位，不先舍入目标金额', () => {
  assert.equal(evaluate(100, 85, 110.35, 10.35).achieved, true)
  assert.equal(evaluate(100.01, 85, 110.01, 10).achieved, false)
  assert.equal(evaluate(100.01, 85, 110.02, 10).achieved, true)
  assert.equal(evaluate(100.01, 85, 110.01, 10).gap, -0.001)
})
