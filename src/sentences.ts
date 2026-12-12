import { extractFacts } from './facts'

export type Sentence = { text: string; before: string; start: number }
export type DocumentSentences = { sentences: Sentence[]; tail: string }

const abbreviation = /\b(?:Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|e\.g|i\.e|Fig|No|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec|[A-Z])\.$/u
const dotted = /\b(?:[A-Za-z]\.)+[A-Za-z]\.$/u
const closer = /["'”’»」』）》)\]]/u
const punctuation = /[.!?。！？…]/u
const quotePairs = new Map([['“', '”'], ['‘', '’'], ['«', '»'], ['「', '」'], ['『', '』'], ['"', '"'], ["'", "'"]])
const paragraph = /\r?\n[ \t]*\r?\n/uy

function matchedQuotes(text: string) {
  const pairs = new Map<number, number>()
  const stack: { start: number; close: string }[] = []
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    const apostrophe = /['’]/u.test(char) && /[\p{L}\p{N}]/u.test(text[i - 1] ?? '') &&
      /[\p{L}\p{N}]/u.test(text[i + 1] ?? '')
    if (apostrophe) continue
    if (stack.at(-1)?.close === char) {
      pairs.set(stack.pop()!.start, i)
    } else {
      const close = quotePairs.get(char)
      if (close && (char !== "'" || !/[\p{L}\p{N}]/u.test(text[i - 1] ?? ''))) stack.push({ start: i, close })
    }
  }
  return pairs
}

export function splitSentences(text: string): DocumentSentences {
  const sentences: Sentence[] = []
  const protectedDots = new Set<number>()
  for (const fact of extractFacts(text)) {
    if (!['url', 'email', 'doi', 'date', 'number', 'time', 'currency', 'percent', 'citation'].includes(fact.kind)) continue
    for (let index = fact.start; index < fact.end - 1; index++) {
      if (text[index] === '.') protectedDots.add(index)
    }
  }
  const quotes = matchedQuotes(text)
  let quoteEnd = -1
  let start = 0
  function emit(end: number) {
    const chunk = text.slice(start, end)
    const body = chunk.trim()
    if (!body) return
    const bodyStart = start + chunk.indexOf(body)
    sentences.push({ before: text.slice(start, bodyStart), text: body, start: bodyStart })
    start = bodyStart + body.length
  }
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    quoteEnd = Math.max(quoteEnd, quotes.get(index) ?? -1)
    if (index > quoteEnd && (char === '\n' || char === '\r')) {
      paragraph.lastIndex = index
      if (paragraph.test(text)) emit(index)
    }
    if (!punctuation.test(char) || protectedDots.has(index)) continue
    let end = index + 1
    while (end < text.length && (punctuation.test(text[end]) || closer.test(text[end]))) end++
    if (end <= quoteEnd) continue
    const next = text.slice(end).trimStart()[0] ?? ''
    if (char === '.') {
      const prefix = text.slice(Math.max(start, index - 22), index + 1)
      if (/\d\.\d/u.test(text.slice(index - 1, index + 2)) ||
        (next && abbreviation.test(prefix) && !dotted.test(prefix)) ||
        (dotted.test(prefix) && /^[a-z0-9]/u.test(next))) continue
    }
    const english = /[.!?]/u.test(char)
    const attribution = index < quoteEnd && /^[a-z,]/u.test(next)
    if (!attribution && (!english || end === text.length || /\s|\p{Script=Han}/u.test(text[end]))) emit(end)
    index = end - 1
  }
  emit(text.length)
  return { sentences, tail: text.slice(start) }
}
