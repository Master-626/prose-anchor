export type FactKind = 'number' | 'percent' | 'date' | 'time' | 'currency' | 'url' | 'email' | 'doi' | 'citation' | 'quote' | 'name' | 'custom'
export type Fact = { id: string; text: string; kind: FactKind; start: number; end: number }

const number = String.raw`[+−-]?(?:(?:[0-9]{1,3}(?:[, ][0-9]{3})+|[0-9]+)(?:\.[0-9]+)?|\.[0-9]+)(?:[eE][+−-]?[0-9]+)?`
const written = '[零〇一二两三四五六七八九十百千万亿]+'
const datePart = '(?:[0-9]+|' + written + ')'
const months = 'January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec'
const patterns: [FactKind, RegExp][] = [
  ['url', /(?:https?:\/\/|www\.)[^\s<>"“”«»「」『』，。！？；、]+/giu],
  ['email', /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi],
  ['doi', /\b10\.\d{4,9}\/[-._;()/:A-Z0-9]+/gi],
  ['citation', /\[\d+(?:\s*[,;–-]\s*\d+)*\]|\([\p{L}][^()\n]{0,65}?,\s*(?:19|20)\d{2}[a-z]?(?:,\s*p{1,2}\.\s*\d+)?\)/gu],
  ['date', new RegExp(String.raw`\b\d{4}[-/]\d{1,2}[-/]\d{1,2}(?!\d)|(?:${datePart}年\s*)?${datePart}月\s*${datePart}[日号]|\b(?:${months})\.?\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?\b|\b\d{1,2}\s+(?:${months})\.?\s+\d{4}\b`, 'gi')],
  ['time', /\b\d{1,2}:\d{2}(?::\d{2})?(?:[ \t]?(?:a\.?m\.?|p\.?m\.?)(?![a-z]))?|(?:上午|下午|晚上|中午)?\d{1,2}[点时](?:\d{1,2}分|半)?/giu],
  ['currency', new RegExp(String.raw`(?:[$€£¥][ \t]*${number}(?:[ \t]*[万亿]?元)?|\b(?:USD|EUR|GBP|CNY|RMB)\b[ \t]*${number}|${number}[ \t]*(?:[万亿]?元|美元|欧元|英镑|人民币|(?:USD|EUR|GBP|CNY|RMB)\b))`, 'giu')],
  ['percent', new RegExp(String.raw`${number}[ \t]*%|百分之(?:${number}|${written}(?:点${written})?)`, 'gu')],
  ['quote', /"[^"\n]+"|“[^”\n]+”|«[^»\n]+»|「[^」\n]+」|『[^』\n]+』/gu],
  ['name', /《[^》\n]+》|\b[A-Z][a-z]+(?:[ \t]+(?:[A-Z][a-z]+|[A-Z]{2,})){1,5}\b|\b[A-Z]{2,}\b/gu],
  ['name', /[\p{Script=Han}]{1,16}?(?:大学|学院|公司|银行|研究院|研究所|委员会|博物馆|图书馆)|(?<![\p{L}\p{N}_])\p{Lu}\p{Ll}{2,}(?![\p{L}\p{N}_])/gu],
  ['number', new RegExp(String.raw`(?<![a-z0-9.])${number}(?:[ \t]*(?:km/h|m/s|kg|mg|km|cm|mm|mL|kWh|GB|MB|ms|m|g|s|h|L|°C|°F)(?![a-z0-9])|[ \t]*(?:公里|千米|厘米|毫米|公斤|千克|毫克|克|小时|分钟|秒|摄氏度|人|台|次|件|万|亿)|[\t\p{Zs}]*‰)?`, 'giu')],
]

const nonNames = /^(?:In Conclusion|In Summary|To Sum Up|Last But Not Least)$/
const nameLead = /^(?:The|A|An|This|That) /u
const singleWord = /^\p{Lu}\p{Ll}+$/u
const commonWord = /^(?:The|This|That|These|Those|And|But|For|With|From|Into|About|When|Where|Which|While|After|Before|Moreover|Firstly|Secondly|However|Therefore|Finally|Overall|Also|Then|Yes|Not|See|Note|Read|Its|Our|Your|They|She|His|Her|Their|Summary|Conclusion|English|Chinese)$/u
function startsSentence(text: string, start: number, facts: Fact[]) {
  let newlines = 0
  let index = start - 1
  for (; index >= 0 && /[\s"'“”‘’«»「」『』([（)\]）]/u.test(text[index]); index--) {
    if (text[index] === '\n') newlines++
  }
  return index < 0 || newlines >= 2 || (
    /[.!?。！？]/u.test(text[index]) &&
    !facts.some((fact) => fact.kind === 'time' && fact.end === index + 1)
  )
}
const terminal = /[.,!?;:]/u
const brackets = new Map([[')', '('], [']', '['], ['}', '{'], ['）', '（'], ['】', '【']])

function trimLink(value: string, wrapper?: string) {
  const unpaired = new Set<number>()
  const openings = new Map<string, number>()
  for (let i = 0; i < value.length; i++) {
    const char = value[i]
    const open = brackets.get(char)
    if (open) {
      const count = openings.get(open) ?? 0
      if (count) openings.set(open, count - 1)
      else {
        if (open === wrapper) return value.slice(0, i)
        unpaired.add(i)
      }
    } else if (/[([{（【]/u.test(char)) openings.set(char, (openings.get(char) ?? 0) + 1)
  }
  let end = value.length
  while (end > 0 && (terminal.test(value[end - 1]) || unpaired.has(end - 1))) end--
  return value.slice(0, end)
}

// One output code unit per input code unit keeps offsets tied to the original draft.
export function foldWidth(text: string) {
  return text.replace(/[\uFF01-\uFF5E\u3000\uFFE5\uFFE1]/gu, (char) => {
    if (char === '　') return ' '
    if (char === '￥') return '¥'
    if (char === '￡') return '£'
    return String.fromCharCode(char.charCodeAt(0) - 0xfee0)
  })
}

export function normalizeFact(text: string, kind: FactKind) {
  if (kind === 'url') return text.trim()
  const folded = foldWidth(text).normalize('NFC').trim()
  if (kind === 'doi' || kind === 'email') return folded
  const spaced = folded.replace(/\s+/gu, ' ')
  if (kind === 'time') {
    return spaced.replace(/([ap])\.?m\.?$/iu, (_, period: string) => period.toLowerCase() + 'm').replace(/ /gu, '')
  }
  if (!['number', 'percent', 'currency', 'date'].includes(kind)) return spaced
  return spaced.replace(/(?<=\d)[, ](?=\d{3}(?:\D|$))/gu, '')
    .replace(/−/gu, '-').replace(/ /gu, '')
}

export function factKey(fact: Pick<Fact, 'text' | 'kind'>) {
  return fact.kind + ':' + normalizeFact(fact.text, fact.kind)
}

export function extractFacts(text: string): Fact[] {
  const folded = foldWidth(text)
  const facts: Fact[] = []
  for (const [kind, pattern] of patterns) {
    for (const match of (kind === 'url' ? text : folded).matchAll(pattern)) {
      let value = match[0]
      let start = match.index
      if (kind === 'url') {
        const wrapper = text[start - 1]
        if (wrapper !== '<' || text[start + value.length] !== '>') value = trimLink(value, wrapper)
      } else if (kind === 'doi') {
        value = trimLink(value)
      }
      if (kind === 'name') {
        if (nonNames.test(value)) continue
        if (singleWord.test(value) && (commonWord.test(value) || startsSentence(folded, start, facts))) continue
        if (/^\p{Script=Han}/u.test(value)) {
          const name = value.replace(/^.*(?:就读于|毕业于|任职于|来自|前往|参观|位于|在|与|到|由|赴|该)/u, '')
          if (name !== value) {
            if (!/^\p{Script=Han}+(?:大学|学院|公司|银行|研究院|研究所|委员会|博物馆|图书馆)$/u.test(name)) continue
            start += value.length - name.length
            value = name
          }
          if (/^(?:这个|那个|这家|那家|一家|某家|所有|各地)/u.test(value)) continue
        }
        const lead = value.match(nameLead)?.[0]
        if (lead) {
          value = value.slice(lead.length)
          if (!value.includes(' ') && !/^[A-Z]{2,}$/u.test(value)) continue
          start += lead.length
        }
      }
      const end = start + value.length
      if (facts.some((fact) => {
        if (start >= fact.end || end <= fact.start) return false
        if (kind === 'quote' && start <= fact.start && end >= fact.end) return false
        if (fact.kind === 'quote' && start >= fact.start && end <= fact.end) return false
        return true
      })) continue
      facts.push({ id: kind + '-' + start, kind, text: text.slice(start, end), start, end })
    }
  }
  return facts.sort((a, b) => a.start - b.start)
}

export function customFact(term: string): Fact {
  return { id: 'custom:' + term, kind: 'custom', text: term, start: -1, end: -1 }
}

// Textarea edits usually replace one span. Match surviving occurrences by offset
// on either side of that span, then check that their extracted value still agrees.
export function reconcileUnlocked(before: string, after: string, facts: Fact[], unlocked: ReadonlySet<string>) {
  if (before === after || unlocked.size === 0) return new Set(unlocked)
  let prefix = 0
  while (prefix < Math.min(before.length, after.length) && before[prefix] === after[prefix]) prefix++
  let suffix = 0
  while (suffix < Math.min(before.length, after.length) - prefix &&
    before[before.length - suffix - 1] === after[after.length - suffix - 1]) suffix++

  const next = new Set(facts.filter((fact) => fact.kind === 'custom' && unlocked.has(fact.id)).map((fact) => fact.id))
  const surviving = new Map(extractFacts(after).map((fact) => [fact.id, fact]))
  for (const fact of facts) {
    if (fact.kind === 'custom' || !unlocked.has(fact.id)) continue
    const start = fact.end <= prefix ? fact.start
      : fact.start >= before.length - suffix ? fact.start + after.length - before.length : -1
    const candidate = surviving.get(fact.kind + '-' + start)
    if (candidate && candidate.text === fact.text) next.add(candidate.id)
  }
  return next
}
