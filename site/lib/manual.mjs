import { analyze } from './coach.mjs'
import { esc, icon, num, options, signed, step, tags } from './view.mjs'

const prompts = {
  revenue: '预期的收入增速对应哪个报告期？能否找到相同口径的原文核对？',
  contract: '我有没有区分新签订单、可用产能和已经完成的交付？',
  momentum: '当初是否先写下观察区间和成交量基准，再检验量价变化？',
  unknown: '当时有哪些资料可以支持这项假设，什么证据会改变我的判断？',
}
const trim = (text) => String(text ?? '').trim()
const local = (value) => Date.parse(value + ':00+08:00')
const validDay = (day) =>
  /^\d{4}-\d{2}-\d{2}$/.test(day) &&
  Number.isFinite(Date.parse(day)) &&
  new Date(day).toISOString().slice(0, 10) === day
const validTime = (time) => /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
function asCents(value) {
  const text = trim(value)
  const cents = Math.round(Number(text) * 100)
  if (!/^\d+(?:\.\d{1,2})?$/.test(text) || !Number.isSafeInteger(cents) || cents <= 0)
    throw Error('每股价格应大于零，最多保留两位小数。')
  return cents
}

// Self-reported evidence never acquires the sample's verified status.
// Only the "before" object is exposed to the first review screen.
export function prepareManual(input, now = Date.now()) {
  const name = trim(input.name),
    at = trim(input.at),
    end = trim(input.end)
  if (!name || name.length > 40) throw Error('请填写不超过 40 字的标的名称或代号。')
  if (!validDay(at.slice(0, 10)) || at[10] !== 'T' || !validTime(at.slice(11)) || local(at) > now)
    throw Error('请核对历史交易日期与时间。')
  if (!validDay(end) || local(end + 'T15:00') <= local(at) || local(end + 'T15:00') > now)
    throw Error('请选取决策后已经收盘的复盘日期，按北京时间 15:00 判断。')
  const entry = asCents(input.price)
  const final = trim(input.close) ? asCents(input.close) : null
  const shares = Number(input.shares)
  if (
    !/^\d+$/.test(trim(input.shares)) ||
    shares < 1 ||
    !Number.isSafeInteger(shares * Math.max(entry, final ?? 0))
  )
    throw Error('请核对股数与金额，股数须为正整数。')
  const reason = input.origin === 'missing' ? '' : trim(input.reason)
  if (reason.length > 500) throw Error('请将理由精简到 500 字以内。')
  const memory = input.origin === 'memory' ? reason : ''
  const original = memory ? '' : reason
  const parsed = analyze(original)
  if (parsed.blocked) throw Error(parsed.hint)
  const topic = !original ? 'unknown' : Object.hasOwn(tags, input.topic) ? input.topic : parsed.topic
  const title = trim(input.event),
    date = trim(input.eventDate),
    time = trim(input.eventTime),
    source = trim(input.source)
  let event = null
  if (title || date || time || source) {
    if (!title || !validDay(date) || !source || (time && !validTime(time)))
      throw Error('添加事件时，请填写标题、有效的公开日期和出处。未知时分可以留空。')
    if (date > end || (time && local(date + 'T' + time) > local(end + 'T15:00')))
      throw Error('此事件晚于复盘日收盘，请修改窗口或移除事件。')
    const moment = date + 'T' + time
    const uncertain = (!time && (date === at.slice(0, 10) || date === end)) || moment === at
    const phase = uncertain ? 'pending' : moment < at ? 'before' : 'after'
    event = { title, date, time, source, phase }
  }
  return {
    before: {
      name,
      at,
      price: entry / 100,
      shares,
      reason: original,
      topic,
      event: event?.phase === 'before' ? event : null,
    },
    after: {
      end,
      memory,
      event: event?.phase === 'before' ? null : event,
      close: final === null ? null : final / 100,
      closeSource: trim(input.closeSource) || '手动填写',
      profit: final === null ? null : ((final - entry) * shares) / 100,
      pct: final === null ? null : ((final - entry) * 100) / entry,
    },
  }
}

const field = (name, label, attrs) => `<label class="field">${label}<input name="${name}" ${attrs}></label>`
const button = (id, label, cls = 'outlined') =>
  `<button type="button" class="${cls}" id="manual-${id}">${label}</button>`
const eventText = (e) =>
  e
    ? `<p><strong>${esc(e.date)} ${esc(e.time)} · ${esc(e.title)}</strong></p>
  <p class="desc">自报出处　${esc(e.source)}</p>`
    : ''
const heading = (
  title,
  desc,
) => `<div class="page-heading"><div><h1>${title}</h1><p class="desc">${desc}</p></div>
  ${button('home', icon('back') + ' 返回示例')}</div>`

const localStyles = `<style>
  .manual .panel{display:flex;flex-direction:column;gap:14px;min-width:0;overflow-wrap:anywhere}
  .manual .panel>h2:not(:first-child){margin-top:10px}
  .manual .panel>button{align-self:flex-start}
  .manual .panel>button.primary{align-self:stretch}
  .manual .panel p{margin:0;line-height:1.65}
  .manual .panel .field{display:flex;flex-direction:column;min-width:0;gap:6px}
  .manual .panel .row{flex-wrap:wrap;gap:12px}
  .manual .row .field{flex:1 1 130px}
  .manual .field :is(input,select,textarea){width:100%;min-width:0;max-width:100%}
  .manual .field textarea{resize:vertical;line-height:1.6}
  .manual #manual-tip,.manual #manual-recall:not(:empty){padding:12px 14px;background:#edf6f6;border-radius:10px;color:#215657}
  .manual #manual-error{color:#903820}
  .manual :is(#manual-recall,#manual-error,#manual-status):empty{display:none}
</style>`

export function startManual(root, { onHome, onSave, recall }) {
  let version = 1
  const get = (id) => root.querySelector('#manual-' + id)
  const setPage = (html) => {
    root.innerHTML = localStyles + `<div class="manual">${html}</div>`
    get('home').onclick = onHome
    root.focus({ preventScroll: true })
    root.scrollIntoView({ block: 'start' })
  }
  const previous = (topic) => {
    const rows = recall(topic)
    return rows.length
      ? `<div><strong>上次留下的问题</strong>${rows
          .map((r) => `<p class="desc">${esc(typeof r === 'string' ? r : r.question)}</p>`)
          .join('')}</div>`
      : ''
  }

  function edit(values = {}) {
    setPage(
      heading('复盘其他交易', '仅在本页使用匿名记录。行情和事件均由你填写，不联网查询。') +
        `
    <form id="manual-form" autocomplete="off">
      <div class="grid">
        <section class="panel">
          ${step('交易与理由', 'pen')}
          ${field('name', '标的名称或代号', 'required maxlength="40" placeholder="如 A 公司"')}
          ${field('at', '买入时间 · 北京时间', 'type="datetime-local" required')}
          <div class="row">
            ${field('price', '买入价（元 / 股）', 'type="number" min="0.01" step="0.01" required')}
            ${field('shares', '数量（股）', 'type="number" min="1" step="1" required')}
          </div>
          <label class="field">理由来源<select name="origin">${options({ original: '当时笔记', memory: '事后回忆', missing: '没有记录' }, 'original')}</select></label>
          <label class="field">当时理由 · 选填<textarea rows="3" name="reason" maxlength="500" placeholder="用一句话写下当时的判断与依据"></textarea></label>
          <label class="field">核查主题 · 可手动确认<select name="topic">${options(tags, 'unknown')}</select></label>
          <p class="desc" id="manual-tip" aria-live="polite"></p>
          <div id="manual-recall" data-recall=""></div>
        </section>
        <section class="panel">
          ${step('历史事件 · 选填', 'calendar')}
          ${field('event', '事件标题', 'maxlength="100" placeholder="如 季度报告披露"')}
          <div class="row">
            ${field('eventDate', '首次公开日期', 'type="date"')}
            ${field('eventTime', '公开时分 · 可留空', 'type="time"')}
          </div>
          ${field('source', '事件出处', 'maxlength="240" placeholder="公告名称与页码，或公开链接"')}
          <p class="desc">只知道同日日期时，事件将单独列为时间待核。</p>
          ${step('复盘截止日', 'bars')}
          <div class="row">
            ${field('end', '复盘日期', 'type="date" required')}
            ${field('close', '收盘价（元 / 股）', 'type="number" min="0.01" step="0.01" placeholder="缺失留空"')}
          </div>
          ${field('closeSource', '行情出处 · 选填', 'maxlength="160" placeholder="如 日线行情收盘价"')}
          <p class="desc">请核对交易日、同一标的与价格口径。复盘以北京时间 15:00 为界，不自动处理分红或除权。</p>
          <p id="manual-error" role="alert"></p>
          <button class="primary" type="submit">${icon('lock')}锁定并回看当时</button>
        </section>
      </div>
    </form>`,
    )
    const form = get('form'),
      fields = form.elements
    for (const [k, v] of Object.entries(values)) {
      const control = fields.namedItem(k)
      if (control) control.value = v
    }
    const update = (choose = true) => {
      const noRecord = fields.origin.value === 'missing'
      const memory = fields.origin.value === 'memory'
      fields.reason.disabled = noRecord
      const raw = noRecord || memory ? '' : fields.reason.value.trim()
      const result = analyze(raw)
      if (choose) fields.topic.value = result.topic
      fields.topic.disabled = !raw || result.blocked
      const topic = fields.topic.value
      get('tip').textContent = memory
        ? '回忆将在揭晓后单列，不参与原始判断。'
        : !raw
          ? '没有原始理由时仅核对事实。'
          : result.blocked
            ? result.hint
            : '本地识别为「' + tags[result.topic] + '」。' + prompts[topic]
      get('recall').dataset.recall = fields.topic.disabled ? '' : topic
      get('recall').innerHTML = fields.topic.disabled ? '' : previous(topic)
    }
    fields.reason.oninput = () => update()
    fields.origin.onchange = () => update()
    fields.topic.onchange = () => update(false)
    update(!values.topic)
    form.onsubmit = (e) => {
      e.preventDefault()
      const draft = Object.fromEntries(new FormData(form))
      try {
        const { before, after } = prepareManual(draft)
        locked(draft, before, after)
      } catch (err) {
        get('error').textContent = err.message
      }
    }
  }

  function locked(draft, before, after) {
    const b = before
    setPage(
      heading('回到决策时点', '手动记录 · 未经独立核验。先看当时写下的判断，再查看结果。') +
        `
      <div class="grid">
        <section class="panel">
          ${step(esc(b.name), 'clock')}
          <p>${esc(b.at.replace('T', ' '))} · 北京时间</p>
          <p>买入 ${num(b.shares, 0)} 股，每股 ${num(b.price)} 元</p>
          <p>${esc(b.reason || '未提供原始笔记，不推测当时动机。')}</p>
          ${step('当时可查', 'file')}
          ${eventText(b.event) || '<p class="desc">没有能确定早于决策时点的事件。</p>'}
          <div id="manual-recall" data-recall="${b.reason ? b.topic : ''}">${b.reason ? previous(b.topic) : ''}</div>
          ${button('edit', '修改记录')}
        </section>
        <section id="manual-later" class="panel">
          ${step('先检查判断依据', 'target')}
          <p>${esc(prompts[b.topic])}</p>
          <p class="desc">已隐藏后续价格与事件。想一想，当时的判断在什么条件下会被推翻？</p>
          ${button('reveal', '揭晓复盘结果 ' + icon('arrow'), 'primary')}
        </section>
      </div>`,
    )
    get('edit').onclick = () => {
      version++
      edit(draft)
    }
    get('reveal').onclick = () => reveal(b, after)
  }

  function reveal(b, a) {
    const target = get('later')
    const message =
      a.pct === null
        ? '<p>期末收盘价缺失，无法计算账面变化。</p>'
        : `<h3>账面变化 ${signed(a.pct)}　${signed(a.profit, 2, ' 元')}</h3>
      <p>收盘价 ${num(a.close)} 元 / 股 · ${esc(a.closeSource)}</p>
      <p class="desc">变化率按收盘价除以买入价后减一，金额按两者之差乘以股数。未计税费、分红与除权。</p>`
    target.innerHTML = `${step(esc(a.end) + ' · 收盘时', 'bars')}
      ${message}
      ${a.event ? `<h3>${a.event.phase === 'pending' ? '时间待核，未计入事前证据' : '决策之后公开'}</h3>${eventText(a.event)}` : ''}
      ${a.memory ? `<p>事后回忆　${esc(a.memory)}</p>` : ''}
      <p>仅凭自报价格和事件无法判断因果，也不能验证所有原始假设。</p>
      <p class="desc">${b.reason ? '如果不知道盈亏，你还会选择同样的核验标准吗？' : '缺少原始记录，无法判断当时的动机或偏差。'}</p>
      <label class="field">下次核查 · ${esc(tags[b.topic])}<textarea id="manual-question" rows="3" maxlength="150">${esc(prompts[b.topic])}</textarea></label>
      <div class="row">${button('save', '存入清单', 'primary')}${button('again', '再记一笔')}</div>
      <p id="manual-status" role="status"></p>`
    get('save').onclick = () => {
      try {
        const saved = onSave({ question: get('question').value, topic: b.topic, version })
        get('status').textContent =
          saved?.persistent === false
            ? '浏览器存储不可用，清单仅在本次会话有效。'
            : '已加入清单。再次选择同一主题即可回看。'
      } catch (err) {
        get('status').textContent = err.message
      }
    }
    get('again').onclick = () => {
      version = 1
      edit()
    }
    target.tabIndex = -1
    target.focus({ preventScroll: true })
    target.scrollIntoView({ block: 'nearest' })
  }
  edit()
  return () => {
    const recallBlock = get('recall')
    if (recallBlock?.dataset.recall) recallBlock.innerHTML = previous(recallBlock.dataset.recall)
  }
}
