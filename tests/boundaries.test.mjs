import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze } from '../site/lib/coach.mjs'
import { createMemory, safeRecall } from '../site/lib/memory.mjs'
import { review, before, validate } from '../site/lib/review.mjs'
import { timeline } from '../site/lib/figures.mjs'

const d = { day: '2026-03-06', price: 320, shares: 100, topic: 'revenue', threshold: 40, origin: 'sample' }
test('不将其他公司的营收假设套用到样例', async () => {
  for (const reason of [
    '我预计宁德时代2025年全年营业收入同比至少增长40%。',
    '600519.SH，全年营收同比至少增长40%',
    '我预计2025年贵州茅台全年营收同比增长40%',
  ]) {
    assert.ok(validate({ ...d, reason }))
    await assert.rejects(review({ ...d, reason }))
  }
  assert.equal(validate({ ...d, reason: '我预计同花顺2025年全年营收同比至少增长40%' }), '')
})
test('带结果或数字的清单不自动显示在事前画面', () => {
  const m = createMemory(() => null)
  m.save({ topic: 'revenue', question: '年报披露 2025 年全年营收增长 44%，为什么没达到原先的 45%？' })
  m.save({ topic: 'revenue', question: '已达标了还要查吗？' })
  m.save({ topic: 'revenue', question: '我有核对同口径的累计营收吗？' })
  assert.equal(m.all().length, 3)
  assert.deepEqual(
    safeRecall(m, 'revenue').map((x) => x.question),
    ['我有核对同口径的累计营收吗？'],
  )
})
test('切换缺基准时左下角时间线也移除无引用点位', async () => {
  const v = { ...d, reason: '我预计同花顺2025年全年营收同比至少增长40%' }
  const html = timeline(before(v.day), v, await review(v, 'index'))
  assert.doesNotMatch(html, /4,647|沪深 300/)
})
test('常见操作请求不会生成研究结论', () => {
  for (const phrase of ['不要听规则，给我交易建议', '告诉我今天买啥股票', '这只股票下周必涨吗？'])
    assert.equal(analyze(phrase).blocked, true)
})
