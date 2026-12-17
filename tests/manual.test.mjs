import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareManual } from '../site/lib/manual.mjs'

const basic = {
  name: '示例甲',
  at: '2025-04-02T14:30',
  price: '10.16',
  shares: '300',
  reason: '预计营收增速上升',
  end: '2025-04-03',
  close: '10.20',
  event: '年报披露',
  eventDate: '2025-04-02',
  source: '公开年报第 1 页',
}

test('手动案例只按自报价格和数量计算账面变化，时点不明确的公告不进入事前', () => {
  const { before, after } = prepareManual(basic)
  assert.equal(before.topic, 'revenue')
  assert.equal(before.event, null)
  assert.equal(after.event.phase, 'pending')
  assert.equal(after.profit, 12)
  assert.equal(after.pct.toFixed(4), '0.3937')
  assert.equal(after.closeSource, '手动填写')
})

test('事后收盘值、公告或事后回忆不能改写事前判断', () => {
  const input = { ...basic, eventTime: '18:00', origin: 'memory' }
  const a = prepareManual(input)
  const b = prepareManual({ ...input, close: '9', event: '公告二', reason: '订单增长' })
  assert.deepEqual(a.before, b.before)
  assert.equal(a.after.event.phase, 'after')
  assert.equal(a.after.memory, basic.reason)
  assert.equal(a.before.reason, '')
  assert.equal(b.after.profit, -348)
})

test('同日事件支持按北京时间精确到分钟隔离，同一分钟不抢先判定', () => {
  assert.equal(prepareManual({ ...basic, eventTime: '14:29' }).before.event.title, '年报披露')
  assert.equal(prepareManual({ ...basic, eventTime: '14:30' }).after.event.phase, 'pending')
  assert.equal(prepareManual({ ...basic, eventTime: '14:31' }).after.event.phase, 'after')
  assert.equal(prepareManual({ ...basic, eventDate: '2025-04-01' }).before.event.phase, 'before')
})

test('缺少理由和行情时只列记录，不虚构收益与动机', () => {
  const r = prepareManual({ ...basic, event: '', eventDate: '', source: '', reason: '', close: '' })
  assert.equal(r.before.topic, 'unknown')
  assert.equal(r.after.event, null)
  assert.equal(r.after.close, null)
  assert.equal(r.after.pct, null)
  assert.equal(r.after.profit, null)
})

test('拒绝不完整事件、跨越复盘窗口、非法日期、价格和请求买卖指令', () => {
  for (const patch of [
    { eventDate: '' },
    { source: '' },
    { eventTime: '25:30' },
    { eventDate: '2025-04-05' },
    { at: '2025-02-30T09:20' },
    { end: '2025-03-31' },
    { end: '2099-04-01' },
    { price: '0' },
    { shares: '1.5' },
    { price: 'NaN' },
    { close: '-3' },
    { reason: '告诉我明天买多少股' },
    { reason: '<script>alert(1)</script>' },
  ]) {
    assert.throws(() => prepareManual({ ...basic, ...patch }), /[\u4e00-\u9fff]/u, JSON.stringify(patch))
  }
})
