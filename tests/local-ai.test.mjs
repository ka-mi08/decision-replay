import test from 'node:test'
import assert from 'node:assert/strict'
import { suggest } from '../site/lib/local-ai.mjs'

// 自拟留出句不参与训练。这是一组小型冒烟测试，不能外推到真实用户分布。
// 上线前还需独立验证不同用户的口语、错字、否定、多重理由和跨主题误判率。
const holdout = [
  ['revenue', '我判断本季度营业收入同比会增加两成'],
  ['revenue', '我预期明年营收增长会比今年快'],
  ['revenue', '中报里的主营业务收入会持续增长'],
  ['contract', '年末之前在手订单应该可以按期交付'],
  ['contract', '预计三季度新签合同金额明显提高'],
  ['contract', '扩建产能预计年底如期投产'],
  ['momentum', '此前放量突破，我认为股价还会继续走强'],
  ['momentum', '我预计近期放量上涨的趋势会延续到下周'],
  ['momentum', '预计下周股价上涨时成交量也将放大'],
  ['unknown', ''],
  ['unknown', '   '],
  ['unknown', '我只记得朋友提起过这个名字'],
  ['unknown', '净利润同比增长一倍，市盈率下降'],
  ['unknown', '我在等快递订单，请帮我查一下'],
  ['unknown', '给我解释一下什么叫营业收入'],
  ['unknown', '什么时候买入最赚钱？'],
]

for (const [label, input] of holdout) {
  test(`留出样本 ${label}  ${JSON.stringify(input)}`, () => {
    const result = suggest(input)
    assert.equal(result.label, label)
    assert.ok(Number.isFinite(result.score) && result.score >= 0 && result.score <= 1)
    assert.match(result.question, /[？。]$/)
    assert.doesNotMatch(result.question, /买入|卖出|仓位|收益率|保证|\d/)
  })
}

test('指定样例只匹配主题，改动数字不会得出新的数值判断', () => {
  const a = suggest('我预计2025年全年营业收入同比至少增长40%')
  const b = suggest('我预计2026年全年营业收入同比至少增长10%')
  assert.equal(a.label, 'revenue')
  assert.match(a.question, /收入/)
  assert.deepEqual(a, b)
})

// 首轮等权时此句被拒判，改用 6:4 后作为回归用例保留，排除在留出样本外。
test('量价齐升有一个强邻居时可识别', () => {
  assert.equal(suggest('我看这轮量价齐升的走势能够延续').label, 'momentum')
})

test('证据弱或两个主题的相似度接近时拒判', () => {
  assert.equal(suggest('看好产能扩张').label, 'unknown')
  assert.equal(suggest('营收增长，签单数量增加').label, 'unknown')
  assert.equal(suggest(null).label, 'unknown')
})
