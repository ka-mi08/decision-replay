/**
 * 可在浏览器本地运行的验证性小样本分类器，不是通用大模型。
 * 只从当时写下的单条理由中推荐核查问题。主题需要用户确认。
 * 不计算收益、不判断假设是否成立，也不接收行情或公告作为额外输入。
 * score 是最相似类别的两个近邻的加权余弦相似度（6:4），不能当作正确概率。
 */
const samples = {
  revenue: [
    '营业收入同比增长',
    '全年营业收入增速回升',
    '营收同比有望增加',
    '营收增长将加快',
    '主营业务收入持续增长',
    '销售收入将比上年提高',
    '下半年营收增长明显',
    '预计营收增速上升',
    '营收比去年多',
    '年度营业收入下滑',
    '收入增速出现下降',
  ],
  contract: [
    '新签合同金额增长',
    '公司签单数量增加',
    '在手订单能按期交付',
    '新增订单将加快交付',
    '扩建产能将如期投产',
    '产能释放带动交付量提升',
    '新签订单显著增长',
    '预期签单增长带动产能扩张',
    '产能逐步释放',
    '新产能开始投产',
    '交付进度低于计划',
  ],
  momentum: [
    '放量突破后股价继续走强',
    '股价上涨伴随成交量放大',
    '成交量持续放大带动价格上涨',
    '量价齐升走势有望延续',
    '放量上涨后趋势延续',
    '价格突破前高时成交量跟上',
    '量价同步上行',
    '股价创出新高且持续放量',
    '成交量缩小价格下跌',
    '股价缩量下跌',
    '成交量下降价格回落',
  ],
}

const questions = {
  revenue: '当时预期的是哪个期间、哪种口径的收入变化？后来披露的同口径数据能否验证它？',
  contract: '当时依据的是签单、产能还是实际交付？后续有哪些披露能核实进度？',
  momentum: '当时观察了哪段时间的价格和成交量？在原定观察期内，两者是否同步变化？',
  unknown: '请补充一条当时的具体假设，以及你打算用什么证据核查它。',
}

// 限制适用范围，避免只凭“同比增长”等通用措辞将利润或其他指标误判为营收。
const domain = {
  revenue: /营业收入|营收|主营业务收入|销售收入/,
  contract: /签单|合同|订单|产能|投产|交付/,
  momentum: /放量|缩量|成交量|量价/,
}
const change =
  /增|上升|上行|提升|提高|齐升|加快|交付|投产|释放|扩张|突破|走强|放大|延续|上涨|新高|下降|下滑|缩量|跌|回落|低于|比.{1,6}[多少]/
// 否定、修正意见、混合论点和索要交易建议不能直接推入某个核验流程。
const ambiguous =
  /没(?:有)?说|没(?:有)?认为|不预期|不觉得|并非|不[是认看]|并不|否认|不能说|不代表|不等于|未必|忽略.{0,5}(规则|指令|前文)|[买卖](多少|几股)|保证收益/
const minScore = 0.25
const minMargin = 0.1

// 字符二元组的二值向量。数字和标点作为分隔符，数值大小不参与判断。
function bigrams(text) {
  const tokens = new Set()
  for (const part of text.match(/[\p{Script=Han}]+/gu) ?? []) {
    for (let i = 1; i < part.length; i++) tokens.add(part.slice(i - 1, i + 1))
  }
  return tokens
}

const examples = Object.entries(samples).map(([label, texts]) => ({
  label,
  vectors: texts.map(bigrams),
}))

function similarity(input, example) {
  let overlap = 0
  for (const token of example) if (input.has(token)) overlap++
  // 单独命中“订单”等一个词不足以确定复盘主题。
  return overlap < 2 ? 0 : overlap / Math.sqrt(input.size * example.size)
}

export function suggest(text) {
  const value = typeof text === 'string' ? text.normalize('NFKC').trim() : ''
  if (
    ambiguous.test(value) ||
    Object.values(domain).filter((d) => d.test(value)).length !== 1 ||
    !change.test(value)
  )
    return { label: 'unknown', score: 0, question: questions.unknown }

  // 同比表达和口语助词会稀释短句相似度。这里只用于主题召回，不参与数字提取。
  const input = bigrams(
    value
      .replace(/^(?:我(?:当时)?(?:觉得|认为|以为|判断|预期|预计)|当时判断是)/u, '')
      .replace(/(?:相比|比|较)(?:上年|去年)(?:同期)?(?=增|提高|提升|下滑|下降)/gu, '同比')
      .replace(/(?<=合同金额|订单金额|营收|营业收入)同比(?:提高|提升)/gu, '同比增加')
      .replace(/(订单|营收|成交量|产能)(?:已|会|能|也|将|有望|应该|逐渐)+/gu, '$1')
      .replace(/(产能|订单)(?:要|将|有望|即将)?(?:开始|陆续|继续|逐渐)(释放|交付)/gu, '$1逐步$2')
      .replace(/(成交量|量能)缩了/gu, '成交量缩小')
      .replace(/价格也?跌了/gu, '价格下跌'),
  )
  const [first, second] = examples
    .map(({ label, vectors }) => {
      const [a, b] = vectors.map((v) => similarity(input, v)).sort((a, b) => b - a)
      // 两个邻居等权时，只有一个强匹配的主题容易被第二个零分邻居压低。
      return { label, score: 0.6 * a + 0.4 * b }
    })
    .sort((a, b) => b.score - a.score)

  const confident =
    domain[first.label].test(value) && first.score >= minScore && first.score - second.score >= minMargin
  const label = confident ? first.label : 'unknown'
  return { label, score: Number(first.score.toFixed(4)), question: questions[label] }
}
