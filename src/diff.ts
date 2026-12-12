import { splitSentences, type Sentence } from './sentences'

export type Edit = { before?: Sentence; after?: Sentence; changed: boolean }
export type DiffPart = { kind: 'same' | 'removed' | 'added'; text: string }

const tokenize = (text: string) => text.match(/\p{Script=Han}|[\p{L}\p{N}]+|\s+|[^\s]/gu) ?? []
function wordSet(text: string) {
  return new Set(tokenize(text.toLowerCase()).filter((token) => /[\p{L}\p{N}]/u.test(token)))
}
function similarity(a: Set<string>, b: Set<string>) {
  let common = 0
  for (const word of a) if (b.has(word)) common++
  return a.size + b.size ? (2 * common) / (a.size + b.size) : 0
}

export function alignSentences(input: string, output: string) {
  const before = splitSentences(input)
  const after = splitSentences(output)
  const a = before.sentences
  const b = after.sentences
  const edits: Edit[] = []
  const add = (left?: Sentence, right?: Sentence) => edits.push({
    before: left, after: right, changed: left?.text !== right?.text || left?.before !== right?.before,
  })
  const width = b.length + 1
  if ((a.length + 1) * width > 1_000_000) {
    // Use bounded lookahead to preserve nearby matches for unusually long drafts.
    let j = 0
    for (const sentence of a) {
      const offset = b.slice(j, j + 8).findIndex((candidate) => candidate.text === sentence.text)
      if (offset >= 0) for (let skipped = 0; skipped < offset; skipped++) add(undefined, b[j++])
      add(sentence, b[j++])
    }
    for (; j < b.length; j++) add(undefined, b[j])
  } else {
    const aw = a.map((sentence) => wordSet(sentence.text))
    const bw = b.map((sentence) => wordSet(sentence.text))
    const scores = new Float32Array((a.length + 1) * width)
    const choices = new Uint8Array(scores.length)
    for (let i = a.length; i >= 0; i--) {
      for (let j = b.length; j >= 0; j--) {
        const index = i * width + j
        const deletion = i < a.length ? scores[index + width] : -1
        const insertion = j < b.length ? scores[index + 1] : -1
        const likeness = i < a.length && j < b.length
          ? (a[i].text === b[j].text ? 2 : similarity(aw[i], bw[j])) : 0
        const pair = likeness >= 0.24 ? scores[index + width + 1] + likeness : -1
        if (pair >= 0 && pair >= deletion && pair >= insertion) {
          scores[index] = pair
          choices[index] = 1
        } else if (deletion >= 0 && deletion >= insertion) {
          scores[index] = deletion
          choices[index] = 2
        } else if (insertion >= 0) {
          scores[index] = insertion
          choices[index] = 3
        }
      }
    }
    let i = 0
    let j = 0
    while (i < a.length || j < b.length) {
      const choice = choices[i * width + j]
      if (choice === 1) add(a[i++], b[j++])
      else if (choice === 2) add(a[i++])
      else add(undefined, b[j++])
    }
  }
  const paired: Edit[] = []
  for (let index = 0; index < edits.length; index++) {
    const first = edits[index]
    const second = edits[index + 1]
    if (second && ((!first.after && !second.before) || (!first.before && !second.after))) {
      paired.push({ before: first.before ?? second.before, after: first.after ?? second.after, changed: true })
      index++
    } else paired.push(first)
  }
  const last = paired.at(-1)
  if (last && before.tail !== after.tail) last.changed = true
  return { edits: paired, beforeTail: before.tail, afterTail: after.tail }
}
export type Alignment = ReturnType<typeof alignSentences>

export function wordDiff(before: string, after: string): DiffPart[] {
  const a = tokenize(before)
  const b = tokenize(after)
  const width = b.length + 1
  if ((a.length + 1) * width > 300_000) {
    return before === after ? [{ kind: 'same', text: before }]
      : [{ kind: 'removed', text: before }, { kind: 'added', text: after }]
  }
  const scores = new Uint32Array((a.length + 1) * width)
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      const cell = i * width + j
      scores[cell] = a[i] === b[j] ? 1 + scores[cell + width + 1]
        : Math.max(scores[cell + width], scores[cell + 1])
    }
  }
  const parts: DiffPart[] = []
  const push = (kind: DiffPart['kind'], text: string) => {
    const last = parts.at(-1)
    if (last?.kind === kind) last.text += text
    else parts.push({ kind, text })
  }
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      push('same', a[i++])
      j++
    } else if (i < a.length && (j === b.length || scores[(i + 1) * width + j] >= scores[i * width + j + 1])) {
      push('removed', a[i++])
    } else push('added', b[j++])
  }
  return parts
}
