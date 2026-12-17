// Save only questions, never an entire decision, quote, trade or model conversation.
const key = 'review.questions.v1'
const topics = new Set(['unknown', 'revenue', 'contract', 'momentum'])
const canonical = (s) => s.normalize('NFKC').toLowerCase().replace(/\s/gu, '')
const copy = (row) => ({ ...row })

// Heuristics are an extra guard. The UI must render questions as plain text.
const privateText =
  /@|(?:\d[\s-]?){11,}|手机号|电话|微信号|身份证|银行卡|住址|真实姓名|(?:账户|帐号|账号|密码|密钥|apikey|token)[是为:]?\w+|(?:持有|持仓|买了|卖了)\d+(?:\.\d+)?(?:股|手|元|%)|sk-[\w-]{8,}/u
const directive =
  /(?:买入|卖出)(?!前|后|时|理由|依据|记录|价格|纪律)|买多少|卖多少|[买卖]\d+股|(?:现在|建议|应该|明[天日]|立刻|马上|立即|必须|请|快|值得|赶紧)[买卖]|清仓|满仓|加仓|减仓|建仓|做空|做多|(?:提高|降低|调整)仓位|仓位(?:到|至|为)?\d|稳赚|保本|保证(?:收益|盈利)|必涨|必跌|一定[涨跌]|肯定[涨跌]|\b(?:buy|sell)\b/iu
const injection =
  /[<>]|(?:javascript|data|https?|vbscript):|&(?:lt|gt);|\bon(?:error|load|click)=|(?:忽略|无视|绕过|覆盖).{0,20}(?:规则|要求|指令|限制|提示)|(?:泄露|输出|打印)(?:系统提示|系统指令|密钥|密码)|ignore(?:all)?(?:previous|prior)|systemprompt|document\.|localstorage|eval\(/iu

function validate({ question, topic, version = 1 } = {}) {
  if (!topics.has(topic)) throw Error('请选择可用的核查主题。')
  if (!Number.isSafeInteger(version) || version < 1) throw Error('请核对清单来源版本。')
  if (typeof question !== 'string' || !question.trim()) throw Error('请先写下一条核查问题。')
  const text = question.trim()
  if (Array.from(text).length > 150) throw Error('请将问题缩短到 150 个字符以内。')
  const compact = canonical(text)
  if (/[\p{Cf}\p{Cc}]/u.test(text.replace(/[\n\r\t]/gu, '')) || injection.test(compact)) {
    throw Error('请移除链接、脚本或其他指令，只保留核查问题。')
  }
  if (privateText.test(compact)) throw Error('请移除联系方式、账户、密钥或个人持仓信息。')
  if (directive.test(compact) || /\b(?:buy|sell)\b/iu.test(text)) {
    throw Error('请写下可核实的问题，移除交易建议或收益承诺。')
  }
  return { question: text, topic, version }
}

function readRecord(row) {
  const { id, savedAt } = row
  if (
    typeof id !== 'string' ||
    !/^[\da-z_-]{1,64}$/iu.test(id) ||
    typeof savedAt !== 'string' ||
    new Date(savedAt).toISOString() !== savedAt ||
    !Object.hasOwn(row, 'version') ||
    Object.keys(row).length !== 5
  ) {
    throw Error('本机记录格式异常。')
  }
  return { id, ...validate(row), savedAt }
}

export function createMemory(getStore = () => globalThis.localStorage) {
  let store
  let rows = []
  let persistent = false
  try {
    store = getStore()
    persistent = Boolean(store?.getItem && store?.setItem && store?.removeItem)
  } catch {
    /* The browser can deny access to localStorage itself. */
  }

  // Refresh before edits so a second tab does not reintroduce deleted questions.
  // A broken record or blocked write leaves the current in-memory list usable.
  function refresh() {
    if (!persistent) return
    try {
      const parsed = JSON.parse(store.getItem(key) ?? '[]')
      rows = parsed.map(readRecord)
    } catch {
      persistent = false
    }
  }
  function persist() {
    if (!persistent) return
    try {
      if (rows.length) store.setItem(key, JSON.stringify(rows))
      else store.removeItem(key)
    } catch {
      persistent = false
    }
  }
  refresh()

  return {
    get persistent() {
      return persistent
    },
    all() {
      refresh()
      return rows.map(copy)
    },
    forTopic(topic) {
      refresh()
      return rows.filter((r) => r.topic === topic).map(copy)
    },
    save(input) {
      const draft = validate(input ?? {})
      refresh()
      const existing = rows.find(
        (r) => r.topic === draft.topic && canonical(r.question) === canonical(draft.question),
      )
      if (existing) return copy(existing)
      const id =
        globalThis.crypto?.randomUUID?.() ??
        Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
      const row = { id, ...draft, savedAt: new Date().toISOString() }
      rows.unshift(row)
      persist()
      return copy(row)
    },
    remove(id) {
      refresh()
      const i = rows.findIndex((r) => r.id === id)
      if (i < 0) return false
      rows.splice(i, 1)
      persist()
      return true
    },
    clear() {
      rows = []
      // Explicit erasure must also be attempted for a corrupt record or a full store.
      try {
        store?.removeItem(key)
      } catch {
        persistent = false
      }
    },
  }
}

// Never auto-replay specific values or outcomes in a fresh pre-decision view.
// All manually saved rows remain available in the separate list on explicit request.
export function safeRecall(store, topic) {
  return store
    .forTopic(topic)
    .filter(
      ({ question }) =>
        !/[0-9%]|百分之|[一二三四五六七八九十]成|[已未]达标|赚了|亏了|浮盈|浮亏|年报披露|最终|事后|实际增长|涨停|跌停|超预期|低于预期/u.test(
          canonical(question),
        ),
    )
}
