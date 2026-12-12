import { alignSentences, type Edit } from './diff'
import { extractFacts, factKey, normalizeFact, type Fact } from './facts'

function counts(facts: Fact[]) {
  const result = new Map<string, number>()
  for (const fact of facts) {
    const key = factKey(fact)
    result.set(key, (result.get(key) ?? 0) + 1)
  }
  return result
}

function unmatched(facts: Fact[], available: Map<string, number>, preferred?: ReadonlySet<string>) {
  const ordered = preferred
    ? [...facts.filter((fact) => preferred.has(fact.id)), ...facts.filter((fact) => !preferred.has(fact.id))]
    : facts
  const missing = new Set<Fact>()
  for (const fact of ordered) {
    const key = factKey(fact)
    const remaining = available.get(key) ?? 0
    if (remaining > 0) available.set(key, remaining - 1)
    else missing.add(fact)
  }
  return facts.filter((fact) => missing.has(fact))
}

function bySentence(edits: Edit[], facts: Fact[], side: 'before' | 'after') {
  let index = 0
  return edits.map((edit) => {
    const sentence = edit[side]
    const start = index
    while (sentence && index < facts.length && facts[index].start < sentence.start + sentence.text.length) index++
    return facts.slice(start, index)
  })
}

function hasCustomTerm(text: string, fact: Fact) {
  const term = normalizeFact(fact.text, 'custom')
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
  const wordChar = String.raw`[\p{Script=Latin}0-9_]`
  const left = /^[\p{Script=Latin}0-9]/u.test(term) ? `(?<!${wordChar})` : ''
  const right = /[\p{Script=Latin}0-9]$/u.test(term) ? `(?!${wordChar})` : ''
  return term.length > 0 && new RegExp(left + escaped + right, 'u').test(text)
}

export function checkConservation(input: string, output: string, locked: Fact[]) {
  const before = extractFacts(input)
  const after = extractFacts(output)
  const autoLocks = locked.filter((fact) => fact.kind !== 'custom')
  let missing = unmatched(autoLocks, counts(after))
  let added = unmatched(after, counts(before))
  const changed: { before: Fact; after: Fact }[] = []

  if (missing.length && added.length) {
    const edits = alignSentences(input, output).edits
    const originalRows = bySentence(edits, before, 'before')
    const revisedRows = bySentence(edits, after, 'after')
    const lockIds = new Set(autoLocks.map((fact) => fact.id))
    const keptHere = new Set<string>()
    const reusedHere = new Set<string>()
    const candidates: { before: Fact; after: Fact }[] = []

    for (const [row, original] of originalRows.entries()) {
      const revised = revisedRows[row]
      const droppedHere = unmatched(original, counts(revised), lockIds)
      const addedHere = unmatched(revised, counts(original))
      const droppedSet = new Set(droppedHere)
      const addedSet = new Set(addedHere)
      for (const fact of original) if (!droppedSet.has(fact)) keptHere.add(fact.id)
      for (const fact of revised) if (!addedSet.has(fact)) reusedHere.add(fact.id)
      for (const kind of new Set(droppedHere.map((fact) => fact.kind))) {
        const left = droppedHere.filter((fact) => fact.kind === kind)
        const right = addedHere.filter((fact) => fact.kind === kind)
        if (left.length === 1 && right.length === 1) candidates.push({ before: left[0], after: right[0] })
      }
    }

    // Preserve document-wide counts, but attribute repeated values to their aligned
    // occurrences first so an unchanged duplicate cannot mask a local replacement.
    missing = unmatched(autoLocks, counts(after), keptHere)
    added = unmatched(after, counts(before), reusedHere)
    const missingById = new Map(missing.map((fact) => [fact.id, fact]))
    const addedIds = new Set(added.map((fact) => fact.id))
    for (const candidate of candidates) {
      const before = missingById.get(candidate.before.id)
      if (before && addedIds.has(candidate.after.id)) changed.push({ before, after: candidate.after })
    }
  }

  const text = normalizeFact(output, 'custom')
  const missingLocks = new Set(missing)
  for (const fact of locked) {
    if (fact.kind === 'custom' && !hasCustomTerm(text, fact)) missingLocks.add(fact)
  }
  const pairedBefore = new Set(changed.map((pair) => pair.before))
  const pairedAfter = new Set(changed.map((pair) => pair.after))
  return {
    kept: locked.filter((fact) => !missingLocks.has(fact)),
    changed,
    missing: locked.filter((fact) => missingLocks.has(fact) && !pairedBefore.has(fact)),
    added: added.filter((fact) => !pairedAfter.has(fact)),
    pass: missingLocks.size === 0 && added.length === 0,
  }
}

export function conservationGroups(check: ReturnType<typeof checkConservation>) {
  return [
    ['kept', check.kept.map((fact) => fact.text)],
    ['changed', check.changed.map(({ before, after }) => before.text + ' → ' + after.text)],
    ['missing', check.missing.map((fact) => fact.text)],
    ['added', check.added.map((fact) => fact.text)],
  ] as const
}
