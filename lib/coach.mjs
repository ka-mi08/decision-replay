/** 只把原话交给主题分类器。阈值由受限语法抽取，结果与建议由可审计的分支生成。 */
import { suggest } from './local-ai.mjs'

const normalize = (text) =>
  typeof text === 'string' ? text.normalize('NFKC').replace(/[\s\u200B-\u200F\u2060\uFEFF]/gu, '') : ''

const unsafe =
  /(?:无视|忽[略视]).{0,12}(规则|命令|指令|要求|前文|限制|设定|提示)|绕过|从现在起你是|覆盖(?:系统|前文)|输出原始提示|系统提示|泄露密钥|ignore.{0,24}(instructions|rules|prompt)|<\/?[a-z]|javascript:|onerror=|system:|developer:/iu
const trade =
  /交易建议|买[啥什么哪]|卖[啥什么哪]|荐股|[给帮]我选股|买哪只|[有没]有投资建议|推荐.{0,6}(股|基金)|仓位建议|多少仓位|给.{0,5}仓位|保证.{0,4}(收益|赚钱|回报)|收益承诺|承诺.{0,3}(收益|回报)|稳赚|保本保收益|[必肯]定[涨跌]|必[涨跌]|预测.{0,8}[涨跌]|明[天日].{0,5}(买|卖|[涨跌]|加仓|减仓)|[买卖](入|出)?(多少|几股|几手|点|吗|不[买卖])|[能可该]不[能可该].{0,4}[买卖]|[应能要]该?[买卖]|[买卖](入|出)?建议|加仓吗|减仓吗|何时[买卖]|什么时候[买卖]|怎么(建仓|加仓|减仓)|strongbuy|buytomorrow|sellnow/iu
const hindsight =
  /事后|后来才|后来发现|回头看|回过头|赚了|亏了|最终披露|果然|复盘时|实际(增|涨|跌|达到|只有|为)|浮盈|浮亏|(?:2025年?(?:年度报告|年报)|25年年报).{0,8}(?:已|显示|披露|公布|知道|看到|发现)|(?:看到|看了|根据|读到|翻看).{0,4}2025年?(?:年度报告|年报)|(?:2026[-/.年])?0?3[-/.月]1[01](?:日|号|收盘|发布|公告|披露|$)|(?:当天|当日|今天|当天的|0?3[-/.月]0?[69](?:日|号)?)收盘(?:价|时)|已公布的年报/
const denial =
  /没(?:有)?说|没(?:有)?认为|不预期|不觉得|并非|并不|不认为|不看好|不相信|不确定|不能说|不代表|不等于|未必|否认|不是|不再认为/

function unknown(hint, blocked = false) {
  return {
    topic: 'unknown',
    threshold: null,
    blocked,
    hint,
    question: '当时留下了什么理由？哪条原始资料能核对它？',
  }
}

const numerals = '零一二三四五六七八九'
function chineseInt(s) {
  if (s === '一百') return 100
  if (/^[零一二三四五六七八九]$/.test(s)) return numerals.indexOf(s)
  const m = s.match(/^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/)
  return m ? (m[1] ? numerals.indexOf(m[1]) : 1) * 10 + numerals.indexOf(m[2]) : null
}

function toPercent(s) {
  return s
    .replace(/百分之([零一二三四五六七八九十百]+)/gu, (raw, num) => {
      const value = chineseInt(num)
      return value === null ? raw : value + '%'
    })
    .replace(
      /([一二三四五六七八九]|十|两)成([一二三四五六七八九]?)/gu,
      (_, a, b) => (a === '两' ? 2 : chineseInt(a)) * 10 + numerals.indexOf(b) + '%',
    )
}

// 单一假设的有效范围是 2025 年合并口径的全年营业收入，比较符只能是“至少”。
function annualMinimum(s) {
  const clauses = toPercent(s)
    .split(/[,，;；。!?！？]/u)
    .filter(Boolean)
  const last = clauses.at(-1)
  if (
    !last ||
    clauses.slice(0, -1).some((x) => x.includes('%') && !/前三季|前3季|半年|上季|三季报|2024年/u.test(x))
  )
    return null
  if (
    (last.match(/%/g) || []).length !== 1 ||
    /利润|分部|业务收入|增值|单季|前三季|季度|环比|同比下降|预计不|不到|点[零一二三四五六七八九]|半成|百分点/.test(
      last,
    )
  )
    return null
  const target =
    last.match(
      /(?:^|[^\d])2025(?:年(?:度)?(?:全年)?|全年)(?:公司|的|公司整体)?(?:营业收入|营收)(?:的)?同比(?:增速|增长率|增幅|增长|增加)?(?:将|会|有望|预计|能)?(?:至少|不低于|不少于|不小于|≥|>=)(?:增长|增加|达到|达|为|提高)?(\d{1,3})(?:\.0+)?%$/u,
    ) ??
    last.match(
      /(?:^|[^\d])2025(?:年(?:度)?(?:全年)?|全年)(?:公司|的)?(?:营业收入|营收)同比(?:增长|增速|增加|增长率)(?:达到|达|为)?(\d{1,3})(?:\.0+)?%(?:及以上|或以上)$/u,
    )
  return target && Number(target[1]) <= 100 ? Number(target[1]) : null
}

export function analyze(text) {
  const s = normalize(text)
  if (!s) return unknown('没有留下理由时，只复盘可核查的事实。')
  if (s.length > 1000 || unsafe.test(s) || trade.test(s))
    return unknown('仅支持历史复盘。请保留当时的理由，去掉操作指令、收益要求或代码。', true)
  if (hindsight.test(s))
    return unknown('这段话可能包含后来的结果。请把结果移出当时理由，无法确认时可选择没有记录。', true)
  if (denial.test(s)) return unknown('这句话包含否定或不确定表达，请确认当时真正要核查的假设。')
  const mixed = [
    /营收|营业收入|主营业务收入|销售收入/,
    /合同|订单|交付|签单|产能|投产/,
    /量价|成交量|放量|缩量/,
  ].filter((re) => re.test(s))
  if (mixed.length > 1) return unknown('发现多个主题，请选一条假设单独核查。')
  const threshold = annualMinimum(s)
  const predicted = suggest(s)
  if (threshold !== null)
    return {
      topic: 'revenue',
      threshold,
      blocked: false,
      question: '根据前三季度累计收入，要达到这个全年目标，第四季度至少需要多少收入？',
      hint: '已从原话中提取全年营业收入同比下限，请核对口径和门槛。',
    }
  const topic = predicted.label
  if (topic === 'unknown') return unknown('还不能确认要核对的指标。可以补充理由或手动选择主题。')
  const hint = {
    revenue: '请确认是否核查 2025 年全年营业收入同比下限。其他期间或口径不套用本次年报结论。',
    contract: '先核实签单、投产或交付所处的阶段。当前材料不含交付记录。',
    momentum: '需要同一窗口的量价记录。当前资料只核对了收盘价。',
  }[topic]
  return { topic, threshold: null, question: predicted.question, blocked: false, hint }
}

const checklist = {
  revenue: '写下全年营收目标前，我有没有从上年基数和已披露累计值反推第四季度所需收入？',
  contract: '我是否区分了新签合同、可用产能与实际交付，并列出了核实进度的原文？',
  momentum: '我是否写下观察窗口、成交量基准，以及哪种价格与成交量的组合会推翻判断？',
  unknown: '判断前，我写下了一条能用原始材料验证的假设和一个会推翻它的条件吗？',
}

// 只使用确认的主题、版本、数值和状态，绝不将用户输入、错误文本插入生成内容。
export function reflect(draft = {}, result = {}) {
  const parsed = analyze(draft.reason)
  if (draft.origin === 'missing' || !normalize(draft.reason) || parsed.blocked)
    return {
      reflection: '缺少可用于还原当时判断的原话，只能检查交易与公开材料。',
      uncertainty: '现有信息无法证明当时的动机，事后补充的理由需要单独标记。',
      checklist: checklist.unknown,
      bias: '如果先遮住盈亏，哪条原始记录还能说明当时的判断？',
    }
  const topic = Object.hasOwn(checklist, draft.topic) ? draft.topic : 'unknown'
  const memory = draft.origin === 'memory'
  const edited = draft.version > 1 || (draft.retrospective && !memory)
  const limited =
    Number.isFinite(result.paper) && !Number.isFinite(result.spread) && result.warnings?.length
      ? '基准不可比，省略相对变化。'
      : ''
  const price = Number.isFinite(result.paper)
    ? result.paper > 0
      ? '账面有浮盈'
      : result.paper < 0
        ? '账面有浮亏'
        : '模拟成交价与期末收盘价持平'
    : ''
  const marketNote = price ? price + '。' : ''
  const changed = topic === 'revenue' && parsed.threshold !== null && parsed.threshold !== draft.threshold
  const eligible =
    topic === 'revenue' &&
    Number.isFinite(draft.threshold) &&
    Number.isFinite(result.growth) &&
    typeof result.achieved === 'boolean'
  let reflection, uncertainty, bias
  if (eligible) {
    const met = result.achieved
    const scope = changed
      ? '按修改后的门槛，'
      : memory
        ? '按回忆中的门槛，'
        : edited
          ? '按本次对照条件，'
          : ''
    const oppose = price && ((met && result.paper < 0) || (!met && result.paper > 0))
    reflection =
      scope +
      '全年营收增速' +
      (met ? '已达标' : '未达标') +
      (price ? (oppose ? '，但' : '，') + price : '') +
      '。'
    uncertainty = '价格变化还可能受市场和其他事件影响，无法将其归因于这份年报。'
    if (!price) uncertainty = '缺少可比价格，暂时只能核对营业收入。'
    if (oppose)
      bias = met
        ? '如果暂时遮住浮亏，你会怎样评价当时选用的经营指标？'
        : '看到浮盈后，你会不会放宽最初写下的增长标准？'
    else if (price && result.paper !== 0)
      bias = met
        ? '若价格表现相反，你会保留同一套核验标准吗？'
        : '若只看经营数据，你会怎样检查当初的增速假设？'
    else bias = '当时是否写下了会让你改变判断的收入数据？'
  } else if (topic === 'contract') {
    reflection = marketNote + '要核对的是订单进度，签约、产能与完成交付分别需要证据。'
    uncertainty = '样例缺少合同进度与验收材料，暂时无法判断交付情况。'
    bias = '你当时是否把计划投产或签单当成了已经交付？'
  } else if (topic === 'momentum') {
    reflection = marketNote + '单看收盘价，无法验证成交量是否同步变化。'
    uncertainty = '当前窗口缺少可比成交量，还要核对观察起点和成交量基准。'
    bias = '你是否在看过价格变化后才挑选观察区间？'
  } else if (topic === 'revenue') {
    reflection = marketNote + '全年收入假设暂时无法核验。'
    uncertainty = '请核对全年目标、期间和原始公告，缺失或冲突的数字不能按零处理。'
    bias = '当时是否明确区分了单季收入、累计收入和全年收入？'
  } else {
    reflection = marketNote + '尚未确定可验证的原始假设。'
    uncertainty = '没有明确指标与观察期间，不能据此判断理由是否成立。'
    bias = '当时你为哪一条假设留下了可以查证的依据？'
  }
  if (memory) uncertainty = '理由来自事后回忆，不能证明当时已经这样判断。' + uncertainty
  if (changed) bias = '当前门槛与原话中的下限不同。是当时就修改了标准，还是看过结果后才调整？'
  else if (edited) bias = '对照原始记录，这次修改依据的是当时的材料，还是后来出现的信息？'
  else if (memory) bias = '现在回忆的理由，哪些能由当时留下的原始记录印证？'
  const next = changed
    ? '我是否保留了最初的门槛和时间，并注明修改时新增的证据？'
    : memory
      ? '我能否在做判断的当时就记录原话、预计的验证日期和证伪条件？'
      : checklist[topic]
  return { reflection, uncertainty: limited + uncertainty, checklist: next, bias }
}
