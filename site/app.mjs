import { mountMarketChart } from './lib/market-chart.mjs'
import { suggest } from './lib/local-ai.mjs'
import { analyze, reflect } from './lib/coach.mjs'
import { before, lockVersion, validate, review, scopeMismatch } from './lib/review.mjs'
import { createMemory, safeRecall } from './lib/memory.mjs'
import {
  icon,
  esc,
  num,
  yi,
  signed,
  marketMove,
  date,
  tags,
  origins,
  faults,
  options,
  src,
  step,
  warning,
  cta,
} from './lib/view.mjs'
import { goal, timeline, performance, evidence } from './lib/figures.mjs'

let refreshManual
const $ = (s) => document.querySelector(s)
const main = $('#main'),
  dialog = $('#dialog'),
  mem = createMemory()
const sample = {
  day: '2026-03-06',
  price: 320,
  shares: 100,
  reason: '前三季度营收同比增长 39.67%，我预计 2025 年全年营业收入同比至少增长 45%。',
  topic: 'revenue',
  origin: 'sample',
  threshold: 45,
}
let d = { ...sample },
  versions = [],
  results = [],
  stage = 'edit',
  index = 0,
  fault = 'none',
  epoch = 0,
  toastTimer
const active = () => (stage === 'report' ? versions[index] : d)
const data = () => (stage === 'report' ? results[index] : null)
const context = () => before(active().day)
const reminder = '浏览器存储不可用，清单仅在本次会话有效。'
const tally = () => {
  $('#count').textContent = mem.all().length
}
function toast(text) {
  clearTimeout(toastTimer)
  $('#notice').textContent = text
  $('#notice').classList.add('show')
  toastTimer = setTimeout(() => $('#notice').classList.remove('show'), 3300)
}
function resetFocus() {
  main.focus({ preventScroll: true })
  window.scrollTo({ top: 0, behavior: 'instant' })
}
function modal(title, content) {
  $('#modal').innerHTML =
    `<div class="modal-top"><h2 id="modal-title">${esc(title)}</h2><button class="plain" data-act="close" aria-label="关闭">${icon('x')}</button></div><div class="modal-body">${content}</div>`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
const vTag = (v) => (v.retrospective ? '事后对照' : origins[v.origin])
function progress(current) {
  const labels = ['还原决策', '核验结果', '保存问题']
  return labels
    .map((label, i) => {
      const done = i < current
      const text =
        i === 2 && stage === 'report' && !done
          ? `<button type="button" class="jump" data-act="to-lesson">${label}</button>`
          : label
      return `<li class="${i === current ? 'current' : done ? 'complete' : ''}" ${i === current ? 'aria-current="step"' : ''}><b>${done ? icon('check') : i + 1}</b>${text}</li>`
    })
    .join('')
}
function heading(done) {
  return `<div class="page-heading">
   <div class="subject"><div class="title-line"><h1>同花顺</h1><span class="ticker">300033.SZ</span><span class="label">历史样例</span>${done ? `<span class="label version">V${index + 1} · ${vTag(active())}</span>` : ''}</div>
   <div class="range">${icon('calendar')}<span id="start-day">${date(active().day)} 14:30</span>${icon('arrow')}<span>2026.03.11 收盘</span></div></div>
   <ol class="steps" aria-label="复盘进度">${progress(done ? 1 : 0)}</ol>
   </div>`
}

function edit(move = true) {
  stage = 'edit'
  main.innerHTML =
    heading(false) +
    `<div class="grid workspace">
   <div class="panel entry">
    <div class="row"><h2>${icon('note')} ${versions.length ? '调整假设' : '还原决策'}</h2><div class="controls">${versions.length ? `<button data-act="versions" class="plain mini">${icon('history')} 版本记录 (${versions.length})</button>` : ''}<button class="plain mini" data-act="reset">${icon('undo')} 重填样例</button></div></div>
    <form id="input" novalidate>
      <div class="fields"><label class="field when">模拟买入时间
        <select id="day">${options({ '2026-03-06': '03月06日 14:30', '2026-03-09': '03月09日 14:30' }, d.day)}</select></label>
      <label class="field">成交价（元）<input id="price" type="number" min="0.01" step="0.01" value="${d.price > 0 ? d.price.toFixed(2) : ''}"></label>
      <label class="field">数量（股）<input id="shares" type="number" min="1" step="1" value="${Number.isInteger(d.shares) ? d.shares : ''}"></label></div>
      <div class="row reason-label"><label for="reason">当时的投资理由</label><select id="origin" aria-label="理由来源" class="select-mini">${options(origins, d.origin)}</select></div>
      <textarea id="reason" maxlength="420" rows="3" placeholder="写下当时的判断和依据，避免带入事后结果" ${d.origin === 'missing' ? 'disabled' : ''}>${esc(d.reason)}</textarea>
      <div class="ai-box"><div class="row"><strong>${icon('spark')} AI 核查问题</strong><button type="button" data-act="model" class="plain mini">识别依据 ${icon('info')}</button></div><p id="prompt"></p><div id="safety"></div></div>
      <div class="checks"><label class="field">核查主题<select id="topic">${options(tags, d.topic)}</select></label>
        <div id="bound" class="field"><label for="threshold">2025 全年营收同比至少增长</label><div class="percent"><button type="button" data-act="nudge" data-delta="-1" aria-label="降低一个百分点">${icon('minus')}</button><span><input aria-label="增长门槛" id="threshold" type="number" min="0" max="100" step="1" placeholder="待确认" value="${d.threshold ?? ''}"><b>%</b></span><button type="button" data-act="nudge" data-delta="1" aria-label="提高一个百分点">${icon('plus')}</button></div></div>
      </div>
      <p id="hint" class="desc"></p>
      <div class="mobile-audit"><span id="mobile-need"></span><button type="button" class="plain mini" data-act="inspect-pre">查看当时资料 ${icon('chev')}</button></div>
      <div id="recalled"></div>
      <div id="error" role="alert"></div>
      <button type="submit" id="reveal" class="primary wide">${icon('lock')} ${versions.length ? '锁定对照版本' : '锁定假设'}，查看结果 ${icon('arrow')}</button>
    </form>
   </div>
   <aside>
    <div id="goal" class="ink" aria-live="polite"></div>
    <div class="panel timeline"><div class="row">${step('当时可见的信息', 'clock')}<button class="plain mini" data-act="sources">查看来源 ${icon('chev')}</button></div>
      <div id="timeline"></div><div class="locked">${icon('lock')} 锁定假设后，查看后续行情与公告</div>
    </div>
   </aside></div>
   <div class="below"><span>${icon('info')} 交易为模拟记录，行情与财报来自公开历史资料。</span><button data-act="manual" class="plain">复盘其他交易 ${icon('arrow')}</button></div>`
  const form = $('#input')
  form.addEventListener('submit', (e) => {
    e.preventDefault()
    submit()
  })
  form.addEventListener('input', (e) => {
    if (e.target.tagName === 'SELECT') return
    update(e.target.id)
  })
  form.addEventListener('change', (e) => {
    if (e.target.tagName !== 'SELECT') return
    if (e.target.id === 'day') $('#price').value = e.target.value === '2026-03-06' ? '320.00' : '315.00'
    if (e.target.id === 'origin') {
      const hidden = e.target.value === 'missing'
      $('#reason').disabled = hidden
      if (hidden) $('#reason').value = ''
      if (e.target.value === 'sample') $('#reason').value = sample.reason
    }
    update(e.target.id)
  })
  update()
  if (move) resetFocus()
}
function update(changed) {
  if (stage !== 'edit') return
  const reason = $('#reason').value
  const ai = analyze(reason)
  if (changed) epoch++
  if (changed === 'reason' || changed === 'origin') {
    $('#topic').value = ai.topic
    $('#threshold').value = ai.threshold ?? ''
  }
  const topic = $('#topic').value
  const mismatch = scopeMismatch(reason)
  const canCheck =
    !mismatch &&
    topic === 'revenue' &&
    reason.trim() !== '' &&
    !ai.blocked &&
    $('#origin').value !== 'missing'
  const threshold = canCheck && $('#threshold').value !== '' ? $('#threshold').valueAsNumber : null
  d = {
    day: $('#day').value,
    price: $('#price').valueAsNumber,
    shares: $('#shares').valueAsNumber,
    reason,
    topic,
    origin: $('#origin').value,
    threshold,
  }
  const pre = before(d.day)
  $('#start-day').textContent = date(d.day) + ' 14:30'
  for (const btn of document.querySelectorAll('[data-act="nudge"]')) {
    const next = threshold + Number(btn.dataset.delta)
    btn.disabled = !Number.isInteger(threshold) || next < 0 || next > 100
  }
  $('#bound').hidden = !canCheck
  $('#bound').parentNode.classList.toggle('single', !canCheck)
  $('#prompt').textContent = mismatch ? '请选择与判断对应的标的。' : ai.question
  $('#safety').innerHTML = ai.blocked
    ? warning(ai.hint)
    : mismatch
      ? warning('无法确认标的是同花顺。其他标的请用手动复盘。')
      : ''
  $('#hint').textContent = mismatch
    ? '本案例只计算同花顺的营业收入。'
    : ai.blocked
      ? '请先修改理由，或选择没有记录。'
      : d.origin === 'memory'
        ? '事后回忆将标记为补记，仅作对照。'
        : ai.topic !== topic
          ? '已手动更改核查主题。请确认它与原话一致。'
          : ai.threshold != null && ai.threshold !== threshold
            ? '当前门槛与原话不同，将按手动设定的门槛核验。'
            : ai.hint
  $('#timeline').innerHTML = timeline(pre, d)
  $('#goal').innerHTML = goal(pre, Number.isInteger(threshold) ? threshold : null)
  const value = $('#goal .big')?.textContent
  $('#mobile-need').textContent = value ? '第四季度还需 ' + value : '可回看当时的公开信息'
  $('#reveal').disabled = ai.blocked || mismatch
  $('#error').innerHTML = ''
  showRecall()
}
function showRecall() {
  if (stage === 'manual') return refreshManual?.()
  const target = $('#recalled')
  if (!target) return
  const remembered = safeRecall(mem, d.topic)
  target.innerHTML = remembered.length
    ? `<div class="recall"><strong>${icon('save')} 上次留下的核查问题</strong><p>${esc(remembered[0].question)}</p><button type="button" class="plain mini" data-act="list">查看清单（${remembered.length}）</button></div>`
    : ''
}
async function submit() {
  if (stage !== 'edit' || $('#reveal')?.disabled) return
  update()
  const ai = analyze(d.reason)
  const err =
    validate(d) ||
    (ai.blocked && ai.hint) ||
    ($('#threshold').validity.badInput && !$('#bound').hidden ? '请确认增长门槛。' : '') ||
    (!$('#bound').hidden && d.threshold == null ? '请填入 0 到 100 的整数门槛，或选择其他主题。' : '')
  if (err) {
    $('#error').innerHTML = warning(err)
    return
  }
  const token = ++epoch
  const pending = lockVersion(d, versions)
  const next = pending.at(-1)
  const button = $('#reveal')
  button.disabled = true
  try {
    const r = await review(next, fault)
    if (token !== epoch) return
    versions = pending
    results.push(r)
    index = versions.length - 1
    showReport()
  } catch (error) {
    if (token === epoch) {
      $('#error').innerHTML = warning(error.message)
      button.disabled = false
    }
  }
}
function showReport(move = true) {
  stage = 'report'
  const v = active(),
    r = data(),
    coach = reflect(v, r),
    pre = context()
  const available = r.achieved != null
  const initial = versions[0]
  const original = v.version === 1
  const cameFrom = analyze(v.reason).threshold
  main.innerHTML =
    heading(true) +
    `
  <section class="ink summary">
    <div class="recap"><small>${icon('target')} ${original ? '假设核验' : '对照核验'}　/　${tags[v.topic]}</small>
    <h2 id="headline">${esc(coach.reflection)}</h2><p>${available ? `全年营收同比增长 <strong>${num(r.growth)}%</strong>，${r.achieved ? '达到' : '未达到'} ${v.threshold}% <span class="keep">门槛。${src('C')}</span>` : '证据或口径不足，无法判定该假设。'}</p></div>
    <div class="stat" data-move="${marketMove(r.paper)}"><small>模拟账面盈亏</small><b>${signed(r.paper)}</b><span class="${r.profit == null ? '' : 'amount'}">${r.profit == null ? '暂无可用价格' : signed(r.profit, 2, ' 元')}</span></div>
    <div class="stat" data-move="${marketMove(r.spread)}"><small>相对沪深 300</small><b>${signed(r.spread, 2, '')}</b><span>${r.spread == null ? '无法比较' : '个百分点'}</span></div>
  </section>
  <div class="row verifyline">
    <div class="controls"><button data-act="versions" class="plain mini">${icon('history')} 版本记录 (${versions.length})</button>${cta('revise', '修改假设', 'pen', 'plain mini')}</div>
    <span>${icon('lock')} ${v.retrospective ? '事后记录 · 无法代替当时的原始判断' : '当时理由与核查门槛已锁定'}${!original ? ' · 初版门槛 ' + (initial.threshold != null ? initial.threshold + '%' : '未设定') : ''}</span>
    <label>${icon('tune')} 演示数据状态<select id="fault" class="select-mini" aria-label="演示数据状态">${options(faults, fault)}</select></label></div>
  ${r.warnings.map(warning).join('')}
  ${cameFrom != null && v.threshold != null && cameFrom !== v.threshold ? warning('原话写的是 ' + cameFrom + '%，本次手动设为 ' + v.threshold + '%。对照结果不改变原始记录。') : ''}
  <div class="grid report">
    <div class="stack">
      <section class="panel">
        <div class="row">${step('假设与证据', 'file')}<button data-act="sources" class="plain mini">查看来源 ${icon('chev')}</button></div>
        <blockquote><small>${origins[v.origin]} · ${date(v.day)} 14:30</small><p>${esc(v.reason.trim() || '没有留下当时理由')}</p></blockquote>
        ${available ? `<div class="pair"><span>第四季度所需营收 ${src('A')} ${src('B')}<b>${yi(r.need)} <small>亿元</small></b></span><span>第四季度实际营收 ${src('C')} ${src('B')}<b>${yi(r.actual)} <small>亿元</small></b></span></div><div class="row delta"><p>较目标${r.gap < 0 ? '少' : r.gap > 0 ? '多' : '相差'}约 ${num(Math.abs(r.gap) / 1e4)} 万元</p><button class="plain mini" data-act="formula">查看算式 ${icon('chev')}</button></div>` : '<p class="desc">暂不核验增长门槛。可以查看现有材料，补充可核对的假设。</p>'}
      </section>
      <section class="panel">${step('同期市场表现', 'bars')}${performance(r, v)}
      ${r.paper == null ? '' : `<p class="price-note">模拟买入 ${num(v.price)} 元 × ${num(v.shares, 0)} 股，期末 ${num(r.bars.at(-1).stock)} 元。账面盈亏从模拟成交价起算，不含税费与分红。${src('D')}</p>`}</section>
      <section class="panel contrast"><h2>${icon('layers')} 做一次对照</h2><p class="desc">${available ? '只改动增长门槛，比较两次的核验结果和账面盈亏。' : '带着现有证据重新整理一条可以核验的理由。'}初版保留在版本记录中。</p><div class="actions">${cta('revise', '修改假设', 'pen', 'outlined')}${cta('next', '再记一笔', 'arrow', 'plain')}</div></section>
    </div>
    <aside class="stack">
      <section class="panel insights"><div class="row">${step('AI 复盘笔记', 'spark')}<small>本地分析</small></div>
       <h3>可能的行为偏差</h3><p>${esc(coach.bias)}</p>
       <h3>还不能确定什么</h3><p>${esc(coach.uncertainty)}</p>
       <hr>
       <label for="lesson"><strong>给下一次决策留个问题</strong></label>
       <textarea id="lesson" maxlength="150" rows="3">${esc(coach.checklist)}</textarea>
       <div id="saveError" role="alert"></div>
       <button class="primary wide" data-act="save">${icon('save')} 保存到我的清单</button>
       <p class="desc">${mem.persistent ? '仅在本机保存。含具体数字或结果的问题不自动提醒。' : reminder}</p>
      </section>
      <section class="panel timeline">${step('事件时间线', 'clock')}${timeline(pre, v, r)}</section>
    </aside>
  </div>`
  mountMarketChart(main)
  $('#lesson').addEventListener('focus', () => {
    if (!$('[data-act="save"]').classList.contains('saved-now')) $('.steps').innerHTML = progress(2)
  })
  $('#fault').onchange = async (e) => {
    const token = ++epoch
    const nextFault = e.target.value
    e.target.disabled = true
    const rerun = await Promise.all(versions.map((x) => review(x, nextFault)))
    if (token !== epoch) return
    fault = nextFault
    results = rerun
    showReport(false)
    toast(fault === 'none' ? '已恢复正常样例' : '已模拟' + faults[fault])
  }
  if (move) resetFocus()
}

function refreshSaved() {
  const saved = $('[data-act="save"].saved-now')
  if (
    saved &&
    !mem.all().some((x) => x.topic === active().topic && x.question === $('#lesson').value.trim())
  ) {
    $('#lesson').oninput()
  }
}
function listing() {
  const rows = mem.all()
  modal(
    '我的清单 · ' + rows.length,
    `<p class="desc">${mem.persistent ? '仅本机保存。自动提醒会过滤带有具体数字或复盘结果的问题，避免影响下次判断。' : reminder}</p>
 ${rows.length ? rows.map((x) => `<div class="saved"><div><small>${tags[x.topic]}　·　${esc(x.savedAt.slice(0, 10))}　·　V${x.version}</small><p>${esc(x.question)}</p></div><button class="plain" aria-label="删除问题" data-act="remove" data-id="${esc(x.id)}">${icon('trash')}</button></div>`).join('') : '<div class="empty">' + icon('save') + '<h3>还没有核查问题</h3><p>完成一笔复盘后，在 AI 复盘笔记里保存问题。</p></div>'}
 <div class="actions">${rows.length ? cta('clear', '清空清单', 'trash', 'plain') : ''}${cta('close', '返回复盘', 'back', 'outlined')}</div>`,
  )
}
function reset(empty = false) {
  epoch++
  versions = []
  results = []
  index = 0
  fault = 'none'
  d = empty
    ? {
        ...sample,
        price: NaN,
        shares: NaN,
        reason: '',
        origin: 'original',
        topic: 'unknown',
        threshold: null,
      }
    : { ...sample }
  edit()
}
function formulas() {
  const p = context(),
    v = active(),
    r = data()
  modal(
    '数字如何计算',
    `<div class="methods">
 <h3>第四季度所需营收</h3><p>上年全年营收 ×（1 + 增长门槛）− 当年前三季度营收。以披露的元值计算，最后换算成亿元。</p>
 ${v.threshold != null ? `<code>${num(p.base)} × (1 + ${v.threshold}%) − ${num(p.ytd)}</code>` : ''}
 <p>前三季目标完成度 = 前三季度累计营收 ÷ 全年目标营收。全年目标营收按上年全年营收乘以（1 + 增长门槛）计算。</p>
 <p>2024 年报 ${src('A')} 和 2025 年三季报 ${src('B')} 在决策前已公开。三季报取年初至报告期末列，不取单季增速。</p>
 ${r?.achieved != null ? `<h3>全年增速与第四季度实际营收</h3><p>全年增速 = 2025 年全年营收 ${src('C')} ÷ 上年全年营收 ${src('A')} − 1。实际第四季度营收 = 全年营收 ${src('C')} − 前三季度累计营收 ${src('B')}。按未舍入数据比较是否达到门槛。</p>` : ''}
 ${r?.paper != null ? `<h3>模拟账面盈亏</h3><p>期末收盘价 ${src('D')} ÷ 构造成交价 − 1。金额为每股差价乘股数，未计分红、税费。买入价没有通过分钟行情验证。</p><code>(${num(r.bars.at(-1).stock)} − ${num(v.price)}) × ${v.shares} = ${num(r.profit)} 元</code>` : ''}
 ${r?.spread != null ? `<h3>相对市场表现</h3><p>从买入日收盘到复盘日收盘，分别计算个股 ${src('D')} 与沪深 300 ${src('E')} 的简单价格变化率，再相减。未另做复权，无因果含义。</p><code>${signed(r.stock, 4)} − (${signed(r.market, 4)}) = ${signed(r.spread, 4, ' 个百分点')}</code>` : ''}</div>`,
  )
}
function explain() {
  modal(
    '数据与方法',
    `<div class="methods">
 <h3>一份可核查的历史样例</h3>
 <p>同花顺 300033.SZ，交易为构造，财报取自巨潮资讯，日线取自搜狐证券，与腾讯行情交叉比对。样例仅覆盖 2026 年 3 月 5 日至 11 日的五个交易日，并未接入实时交易或券商账户。</p>
 <p>扶摇与 iFinD MCP 的匿名请求均未获授权。当前展示明确标注的历史资料，不会把失败当成“无公告”。样例结果页可以切换五种异常。</p>
 <h3>如何避免事后信息干扰</h3><p>所有时间以北京时间为准。决策当日的完整日线、晚于决策的公告不进入当时证据。同日公告只有日期而没有披露时刻时归入待核。真实用户是否读过公告无法由系统证明。</p>
 <h3>AI 做了什么</h3><p>浏览器内的中文文本分类器根据字符组合和相似样本推荐主题，配合规则提取明确的营收门槛。低把握时请你确认。程序计算数字，复盘问题根据证据、版本和结果匹配生成。当前运行的是本地模型，不调用云端大模型。</p>
 <h3>我的信息存在哪里</h3><p>输入在本页处理，不上传交易、笔记或清单。本页关闭或刷新后，临时交易和版本记录消失。仅主动保存的核查问题会留在本机，可在“我的清单”删除。请勿输入身份证、账户或真实持仓等敏感信息。</p>
 <h3>能力边界</h3><p>自动财务核验只支持该案例的全年营业收入同比下限。其他交易可以手动复盘，资料由用户提供，不自动验证真伪。任何结果均不预测涨跌，不提供买卖、仓位或收益承诺。</p></div>`,
  )
}

function saveQuestion(input) {
  const count = mem.all().length
  const item = mem.save(input)
  tally()
  toast(mem.persistent ? (count === mem.all().length ? '清单中已有这条问题' : '已保存到本机清单') : reminder)
  return { ...item, persistent: mem.persistent }
}
async function manual() {
  const t = ++epoch
  try {
    const { startManual } = await import('./lib/manual.mjs')
    if (t !== epoch) return
    stage = 'manual'
    refreshManual = startManual(main, {
      onHome: () => (versions.length ? showReport() : edit()),
      onSave: saveQuestion,
      recall: (topic) => safeRecall(mem, topic),
    })
    resetFocus()
  } catch {
    toast('手动复盘载入失败，请检查网络后重试。')
  }
}
document.addEventListener('click', (e) => {
  const button = e.target.closest('[data-act]')
  if (!button) return
  e.preventDefault()
  const { act, id } = button.dataset
  const close = () => dialog.close()
  switch (act) {
    case 'to-lesson':
      $('#lesson').focus({ preventScroll: true })
      $('.insights').scrollIntoView({ block: 'center' })
      break
    case 'nudge':
      if (stage === 'edit' && !$('#bound').hidden && !button.disabled) {
        $('#threshold').valueAsNumber += Number(button.dataset.delta)
        update('threshold')
      }
      break
    case 'close':
      close()
      break
    case 'about':
      explain()
      break
    case 'model': {
      const a = analyze(d.reason),
        raw = suggest(d.reason)
      const excluded = a.blocked || scopeMismatch(d.reason) || d.origin === 'missing'
      modal(
        '本地模型如何识别',
        `<div class="methods">
   <h3>模型推荐 · ${excluded ? '暂停分析' : tags[a.topic]}</h3>
   <p>${excluded ? '请先检查标的、输入内容和理由来源。' : esc(a.hint)}</p>
   <h3>文字与样本的匹配</h3><p>在浏览器内把中文拆成相邻字对，与 33 条示例做余弦相似度比较。每类取最相近两条，按 6 比 4 加权。分数低于 0.25 或前两类相差不足 0.10 时交由你确认。</p>
   ${excluded ? '' : '<p>当前近邻分类为「' + tags[raw.label] + '」，相似度为 ' + num(raw.score, 3) + '。相似度不代表判断正确的概率。</p>'}
   <h3>数值单独提取</h3><p>${!excluded && a.threshold != null ? '在原话中找到 2025 年全年营业收入同比下限 ' + a.threshold + '%。前三季度累计同比、单季和非营收数字不作目标。' : '没有可直接使用的全年营收增长门槛。'} 明确的全年下限优先于相似度推荐，核验以你确认的条件为准。</p>
   <h3>证据边界</h3><p>模型只分析输入的理由。计算由程序完成，分类器不读取后续资料或历史持仓。未经确认的推断不写入个人清单。</p></div>`,
      )
      break
    }
    case 'list':
      listing()
      break
    case 'remove':
      mem.remove(id)
      tally()
      listing()
      if (stage === 'report') refreshSaved()
      showRecall()
      toast('已从清单移除')
      break
    case 'clear':
      modal(
        '清空本机清单？',
        `<p>仅删除本应用保存的核查问题，删除后无法恢复。</p><div class="actions">${cta('list', '取消', 'back', 'plain')}${cta('clear-all', '确认清空', 'trash')}</div>`,
      )
      break
    case 'clear-all':
      mem.clear()
      tally()
      listing()
      if (stage === 'report') refreshSaved()
      showRecall()
      break
    case 'formula':
      formulas()
      break
    case 'inspect-pre':
    case 'sources':
      modal('证据与来源', evidence(data()?.sources ?? context().sources, id))
      if (id) document.getElementById('ref-' + id)?.scrollIntoView({ block: 'nearest' })
      break
    case 'new':
      modal(
        '开始一笔复盘',
        `<p class="desc">自定义模式可手动填写任意历史交易。重新载入样例会清除本页旧版本，已存核查问题会保留。</p>
    <button class="choice" data-act="manual">${icon('pen')}<span><b>手动录入其他交易</b><small>填写自己的模拟交易、事件和行情</small></span>${icon('chev')}</button>
    <button class="choice" data-act="next">${icon('file')}<span><b>用案例数据再记一笔</b><small>同花顺公开证据，自己填写成交价和理由</small></span>${icon('chev')}</button>
    <button class="choice" data-act="fresh">${icon('undo')}<span><b>重新载入完整样例</b><small>还原全部模拟输入</small></span>${icon('chev')}</button>`,
      )
      break
    case 'next':
      close()
      reset(true)
      break
    case 'manual':
      close()
      manual()
      break
    case 'fresh':
      close()
      reset()
      break
    case 'reset':
      d = { ...sample }
      edit(false)
      break
    case 'versions':
      modal(
        '版本记录',
        `<p class="desc">仅本页保留，刷新后清除。当前数据状态为“${faults[fault]}”。</p>${versions.map((v, i) => `<button class="choice" data-act="switch" data-id="${i}"><b>V${i + 1}</b><span><b>${vTag(v)} · ${tags[v.topic]} ${v.threshold == null ? '' : v.threshold + '%'} </b><small>${date(v.day)} · ${num(v.price)} 元 × ${v.shares} 股 · ${results[i].achieved == null ? '无法核验' : results[i].achieved ? '达标' : '未达标'}</small></span>${icon('chev')}</button>`).join('')}`,
      )
      break
    case 'switch':
      close()
      epoch++
      index = Number(id)
      showReport()
      break
    case 'revise':
      epoch++
      d = { ...active() }
      edit()
      if (!$('#bound').hidden) {
        $('#threshold').focus()
        $('#threshold').select()
      } else $('#reason').focus()
      break
    case 'save':
      try {
        const v = active()
        saveQuestion({ topic: v.topic, version: v.version, question: $('#lesson').value })
        $('#saveError').textContent = mem.persistent ? '' : reminder
        button.innerHTML = icon('check') + ' 已保存到清单'
        button.classList.add('saved-now')
        $('.steps').innerHTML = progress(3)
        $('#lesson').oninput = () => {
          button.classList.remove('saved-now')
          $('.steps').innerHTML = progress(2)
          button.innerHTML = icon('save') + ' 保存到我的清单'
        }
      } catch (err) {
        $('#saveError').innerHTML = warning(err.message)
      }
      break
  }
})
dialog.addEventListener('close', () => {
  if (!dialog.open) $('#modal').replaceChildren()
})
dialog.addEventListener('click', (e) => {
  if (e.target === dialog && e.target.getBoundingClientRect().width && e.target === e.currentTarget) {
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close()
  }
})
$('#work').onclick = () => (stage === 'manual' ? (versions.length ? showReport() : edit()) : resetFocus())
document.querySelectorAll('[data-icon]').forEach((i) => (i.outerHTML = icon(i.dataset.icon)))
window.addEventListener('storage', () => {
  tally()
  if (stage === 'report') refreshSaved()
  showRecall()
})
tally()
edit(false)
