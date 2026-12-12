import { describe, expect, it } from 'vitest'
import { assemble } from './assemble'
import { checkConservation } from './conservation'
import { demos } from './demo'
import { diagnose } from './diagnose'
import { alignSentences, wordDiff } from './diff'
import { customFact, extractFacts } from './facts'
import { en, zh } from './i18n'
import { makeReport } from './report'
import { splitSentences } from './sentences'
import stylesheet from './style.css?raw'

describe('facts and conservation', () => {
  it('extracts English amounts, references, and names with original offsets', () => {
    const input = 'North Harbor Lab (NHL) used 1,250.50 kg on March 5, 2026 at 9:30 a.m. It rose 18.5% and cost $2,500. See [1], (Survey, 2020), 10.1000/xyz, ops@example.org, https://example.org/a. Read “take 5 mg” and «a phrase».'
    const facts = extractFacts(input)
    expect(facts.map(({ kind, text }) => [kind, text])).toEqual([
      ['name', 'North Harbor Lab'], ['name', 'NHL'], ['number', '1,250.50 kg'], ['date', 'March 5, 2026'],
      ['time', '9:30 a.m.'], ['percent', '18.5%'], ['currency', '$2,500'], ['citation', '[1]'],
      ['citation', '(Survey, 2020)'], ['doi', '10.1000/xyz'], ['email', 'ops@example.org'],
      ['url', 'https://example.org/a'], ['quote', '“take 5 mg”'], ['number', '5 mg'], ['quote', '«a phrase»'],
    ])
    for (const fact of facts) expect(input.slice(fact.start, fact.end)).toBe(fact.text)
  })

  it('extracts Chinese dates, full-width figures, titles, Latin names, and quotes', () => {
    const input = 'North Harbor Lab 在２０２６年１２月１２日和3月5日检查了１，２５０．５公斤，下降１８％，耗资￥５０元。详见《河岸计划》和 https://example.org/a，记载为「文本」和『摘录』。'
    const values = extractFacts(input).map(({ kind, text }) => [kind, text])
    expect(values).toEqual(expect.arrayContaining([
      ['name', 'North Harbor Lab'], ['date', '２０２６年１２月１２日'], ['date', '3月5日'],
      ['number', '１，２５０．５公斤'], ['percent', '１８％'], ['currency', '￥５０元'],
      ['name', '《河岸计划》'], ['url', 'https://example.org/a'], ['quote', '「文本」'], ['quote', '『摘录』'],
    ]))
  })

  it('normalizes formatting and groups an aligned date change separately from a dropped URL', () => {
    const input = 'We sent 1,250 kg on 2026-03-05 and reached 18%. See https://example.org.'
    const output = 'We sent １２５０ kg on 2026-03-06 and reached 18%.'
    const check = checkConservation(input, output, extractFacts(input))
    expect(check.pass).toBe(false)
    expect(check.kept.map((fact) => fact.text)).toEqual(['1,250 kg', '18%'])
    expect(check.missing.map((fact) => fact.text)).toEqual(['https://example.org'])
    expect(check.added).toEqual([])
    expect(check.changed).toMatchObject([{ before: { text: '2026-03-05' }, after: { text: '2026-03-06' } }])
  })

  it('checks repeated locks, unlocked values, custom word boundaries, and new occurrences', () => {
    const input = 'blue (A+B) recorded 5 kg, and later 5 kg.'
    const facts = extractFacts(input)
    expect(checkConservation(input, 'blue (A+B) recorded 5 kg.', [facts[0], customFact('A+B')]).pass).toBe(true)
    expect(checkConservation(input, 'blueberry recorded 5 kg.', [...facts, customFact('blue')]).missing).toHaveLength(2)
    expect(checkConservation('It weighed 5 kg.', 'It weighed 5 kg, then 5 kg.', []).added).toHaveLength(1)
  })

  it.each([
    ['ID', 'IDCode'], ['ID', 'readUUID'], ['ID', 'CaféID'], ['ID', 'IDé'],
    ['Café', 'Cafés'], ['École', 'préÉcole'],
  ])('flags a missing custom lock when %s only occurs inside %s', (term, word) => {
    const lock = customFact(term)
    expect(checkConservation(`Use the ${term}.`, `Use the ${word}.`, [lock])).toMatchObject({ pass: false, missing: [lock] })
  })

  it('ignores punctuation outside links and around bracketed DOIs', () => {
    const input = 'See (https://example.org/a(b)). and (10.1000/xyz.)'
    const facts = extractFacts(input)
    expect(facts).toMatchObject([
      { kind: 'url', text: 'https://example.org/a(b)' },
      { kind: 'doi', text: '10.1000/xyz' },
    ])
    expect(checkConservation(input, 'See https://example.org/a(b) and 10.1000/xyz.', facts).pass).toBe(true)
  })

  it.each(['(URL)', '<URL>'])('locks a trailing period inside %s delimiters', (wrapper) => {
    const input = 'See ' + wrapper.replace('URL', 'https://example.org/report.') + '.'
    const facts = extractFacts(input)
    expect(facts).toMatchObject([{ kind: 'url', text: 'https://example.org/report.' }])
    expect(checkConservation(input, input.replace('report.', 'report'), facts).pass).toBe(false)
  })

  it('keeps a time when AM or PM formatting changes and flags a changed period', () => {
    const input = 'The window runs from 9:30 A.M. (Support will join) to 8:30 pm.'
    const facts = extractFacts(input)
    const output = 'The window runs from 9:30 am (Support will join) to 8:30 p.m.'
    expect(checkConservation(input, output, facts).pass).toBe(true)
    expect(checkConservation(input, output.replace('p.m.', 'a.m.'), facts).pass).toBe(false)
  })

  it.each(['\u00a0', '\u202f'])('locks per-mille figures with Unicode spacing (%j)', (space) => {
    const input = `变化率为2.5${space}‰。`
    const facts = extractFacts(input)
    expect(facts).toMatchObject([{ kind: 'number', text: `2.5${space}‰` }])
    expect(checkConservation(input, '变化率为2.5‰。', facts).pass).toBe(true)
    expect(checkConservation(input, '变化率为2.5。', facts).pass).toBe(false)
  })

  it('locks per-mille figures with their symbol and preserves original offsets', () => {
    const input = '变化率为−２．５ ‰。'
    const facts = extractFacts(input)
    expect(facts).toMatchObject([{ kind: 'number', text: '−２．５ ‰', start: 4, end: 10 }])
    expect(checkConservation(input, '变化率为-2.5‰。', facts).pass).toBe(true)
    expect(checkConservation(input, '变化率为-2.5。', facts).pass).toBe(false)
    expect(checkConservation(input, '变化率为-2.5%。', facts).pass).toBe(false)
  })

  it.each(['en', 'zh'] as const)('passes the %s canned conservation check', (lang) => {
    const { draft, polished } = demos[lang]
    expect(checkConservation(draft, polished, extractFacts(draft))).toMatchObject({ pass: true, missing: [], added: [] })
  })
})

describe('diagnosis', () => {
  it('counts English rules and highlights original expressions', () => {
    const text = "In today's fast-paced world, it’s important to note that this is very useful. Firstly, delve into it. Moreover, read **this** and **that** — yes — now. Overall, it helps."
    const found = diagnose(text)
    expect(found.language).toBe('en')
    expect(found.counts).toMatchObject({ stock: 3, transition: 2, ending: 1, intensifier: 1, punctuation: 4 })
    expect(found.score).toBeGreaterThan(0)
    for (const match of found.matches) expect(text.slice(match.start, match.end)).toBe(match.text)
  })

  it('detects Chinese cliches, transitions, redundant verbs and recaps', () => {
    const result = diagnose('在当今数字化的时代，值得注意的是，首先要进行分析，其次要赋能团队。综上所述，这非常重要。')
    expect(result.language).toBe('zh')
    expect(result.counts).toMatchObject({ stock: 3, transition: 2, filler: 1, ending: 1, intensifier: 1 })
    expect(diagnose('团队完成了分析。').score).toBe(0)
  })

  it('suppresses an isolated dash or bold span', () => {
    expect(diagnose('Read **this** — carefully.').counts.punctuation).toBe(0)
  })
})

describe('sentence review', () => {
  it.each(['Dr. X used', 'Fig. A shows'])('handles abbreviations in "%s", decimals, URLs, quotes, and bilingual paragraphs', (lead) => {
    const first = `${lead} 3.14 kg (e.g. for testing).`
    const original = `  ${first} See https://example.org/v1.2.\r\n\r\n他说：“可以。”下一句！\n`
    const split = splitSentences(original)
    expect(split.sentences.map((sentence) => sentence.text)).toEqual([
      first, 'See https://example.org/v1.2.', '他说：“可以。”', '下一句！',
    ])
    expect(split.sentences[2].before).toBe('\r\n\r\n')
    expect(split.sentences.map((sentence) => sentence.before + sentence.text).join('') + split.tail).toBe(original)
  })

  it('aligns nearby rewrites while preserving matching anchors', () => {
    const alignment = alignSentences('The train is very fast. Keep this. Obsolete entry.', 'The train is fast. Keep this. Fresh note.')
    expect(alignment.edits[0]).toMatchObject({ changed: true, before: { text: 'The train is very fast.' }, after: { text: 'The train is fast.' } })
    expect(alignment.edits[1].changed).toBe(false)
    expect(alignment.edits.slice(2)).toMatchObject([
      { changed: true, before: { text: 'Obsolete entry.' }, after: { text: 'Fresh note.' } },
    ])
    expect(wordDiff('It is very fast.', 'It is fast.')).toContainEqual({ kind: 'removed', text: 'very ' })
    expect(wordDiff('测试通过。', '测试已通过。')).toContainEqual({ kind: 'added', text: '已' })
  })

  it('assembles mixed accept/reject choices and exactly reconstructs both endpoints', () => {
    const input = 'The dog is very calm. Removed footer.\n\nKeep this.\n'
    const output = 'The dog is calm. New detail.\n\nKeep this.'
    const alignment = alignSentences(input, output)
    expect(assemble(alignment, new Set())).toBe(output)
    expect(assemble(alignment, new Set(alignment.edits.flatMap((edit, index) => edit.changed ? [index] : [])))).toBe(input)
    expect(assemble(alignment, new Set([0, 1]))).toBe('The dog is very calm. Removed footer.\n\nKeep this.')
    expect(assemble(alignment, new Set([1]))).toBe('The dog is calm. Removed footer.\n\nKeep this.')
  })

  it('joins a kept insertion and a rejected edit with a sentence boundary', () => {
    const alignment = alignSentences('The dog is very calm.', 'A new note. The dog is calm.')
    expect(assemble(alignment, new Set([1]))).toBe('A new note. The dog is very calm.')
  })

  it('treats trailing whitespace as a reviewable change', () => {
    const alignment = alignSentences('Keep this.\n', 'Keep this.')
    expect(alignment.edits[0].changed).toBe(true)
    expect(assemble(alignment, new Set([0]))).toBe('Keep this.\n')
  })
})

it('exports escaped standalone HTML and a Markdown report with decisions and checks', () => {
  const input = '<script>example</script> really worked. It took 5 kg.'
  const polished = '<script>example</script> worked. It took 5 kg.'
  const alignment = alignSentences(input, polished)
  const rejected = new Set([0])
  const final = assemble(alignment, rejected)
  const locked = extractFacts(input)
  const data = {
    input, polished, final, alignment, rejected, locked, canned: true, language: 'en' as const,
    before: diagnose(input), after: diagnose(polished), finalDiagnosis: diagnose(final),
    polishedCheck: checkConservation(input, polished, locked), finalCheck: checkConservation(input, final, locked),
  }
  const md = makeReport(data, en, 'md')
  expect(md).toContain('## Sentence decisions')
  expect(md).toContain('1. Rejected')
  expect(md).toContain('Canned sample')
  expect(md).toContain('5 kg')
  const html = makeReport(data, en, 'html')
  expect(html).not.toContain('<script>')
  expect(html).toContain('&lt;script&gt;')
  expect(html).toContain('Conservation check passed')
})

it('provides every English dictionary key in Chinese', () => {
  expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort())
  expect(Object.values(zh).every((value) => value.trim().length > 0)).toBe(true)
})

it.each([
  ['We used .5 kg.', 'We used 5 kg.', 'number', '.5 kg'],
  ['The offset was −.5 m.', 'The offset was .5 m.', 'number', '−.5 m'],
  ['The speed reached 5km/h.', 'The speed reached 5km.', 'number', '5km/h'],
  ['We shipped to Paris.', 'We shipped to Rome.', 'name', 'Paris'],
  ['甲大学去年增长百分之三。', '乙大学去年增长百分之三。', 'name', '甲大学'],
  ['北岸公司去年增长百分之三。', '南岸公司去年增长百分之三。', 'name', '北岸公司'],
  ['增幅为百分之三点五。', '增幅为百分之三点六。', 'percent', '百分之三点五'],
  ['会议定于二〇二六年三月五日。', '会议定于二〇二六年三月六日。', 'date', '二〇二六年三月五日'],
  ['See (https://example.org/a,b).', 'See (https://example.org/a,c).', 'url', 'https://example.org/a,b'],
  ['See https://example.org/?q=Ａ.', 'See https://example.org/?q=A.', 'url', 'https://example.org/?q=Ａ'],
  ['费用为3万元。', '费用为3元。', 'currency', '3万元'],
  ['费用为￥2.5亿元。', '费用为￥2.5万元。', 'currency', '￥2.5亿元'],
])('detects a change in %s', (input, output, kind, text) => {
  const facts = extractFacts(input)
  expect(facts).toContainEqual(expect.objectContaining({ kind, text }))
  expect(checkConservation(input, output, facts).pass).toBe(false)
})

it('keeps ordinary sentence starts and generic organization references out of name locks', () => {
  expect(extractFacts('Deliveries restarted. Services improved. Moreover, the work resumed. 这家公司重新开业了。')).toEqual([])
})

it('retains balanced URL punctuation within surrounding prose', () => {
  expect(extractFacts('See (https://[::1]/a(b)), then continue.')).toMatchObject([
    { kind: 'url', text: 'https://[::1]/a(b)' },
  ])
})

it('keeps several same-kind replacements in one sentence ambiguous', () => {
  const input = 'The package weighed 5 kg and measured 2 m.'
  const output = 'The package weighed 6 kg and measured 3 m.'
  expect(checkConservation(input, output, extractFacts(input))).toMatchObject({
    changed: [], missing: [{ text: '5 kg' }, { text: '2 m' }], added: [{ text: '6 kg' }, { text: '3 m' }],
  })
})

it('rejects an adjacent deletion and insertion as a single rewrite', () => {
  const alignment = alignSentences('Shipments resumed. Service improved.', 'Deliveries restarted. Service improved.')
  expect(alignment.edits).toHaveLength(2)
  expect(assemble(alignment, new Set([0]))).toBe('Shipments resumed. Service improved.')
})

it('keeps the paragraph break after rejecting an inserted lead-in', () => {
  const alignment = alignSentences('First stays.\n\nOne new paragraph.', 'First stays.\n\nLead-in. One new paragraph.')
  expect(assemble(alignment, new Set([1]))).toBe('First stays.\n\nOne new paragraph.')
})

it('inserts a space after an accepted quotation before a rejected sentence', () => {
  const alignment = alignSentences('The dog is very calm.', 'She said “Yes.” The dog is calm.')
  expect(assemble(alignment, new Set([1]))).toBe('She said “Yes.” The dog is very calm.')
})

it('keeps quoted utterances together and recognizes sentence-final time abbreviations', () => {
  const input = 'The meeting ended at 5 p.m. We left. He said, “Stop! Then wait.” She left.'
  expect(splitSentences(input).sentences.map((sentence) => sentence.text)).toEqual([
    'The meeting ended at 5 p.m.', 'We left.', 'He said, “Stop! Then wait.”', 'She left.',
  ])
  expect(splitSentences('Meet at 5 p.m. sharp. The seminar will begin.').sentences.map((sentence) => sentence.text)).toEqual([
    'Meet at 5 p.m. sharp.', 'The seminar will begin.',
  ])
})

it('diagnoses both languages and counts shared punctuation once', () => {
  const result = diagnose('Moreover, 值得注意的是，团队完成了测试。 **one** **two**')
  expect(result.language).toBe('zh')
  expect(result.matches.map((match) => match.text)).toEqual(['Moreover', '值得注意的是', '**one**', '**two**'])
  expect(result.counts.punctuation).toBe(2)
})

it('gives editable controls at least 3:1 boundary contrast in both dark modes and in light mode', () => {
  function luminance(hex: string) {
    const [r, g, b] = hex.match(/../gu)!.map((channel) => {
      const value = parseInt(channel, 16) / 255
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    })
    return r * 0.2126 + g * 0.7152 + b * 0.0722
  }
  const palettes = [...stylesheet.matchAll(/:root[^{]*\{([^}]+)\}/gu)]
  expect(palettes).toHaveLength(3)
  expect(stylesheet).toMatch(/textarea, select, input\s*\{\s*border-color: var\(--field-border\)/u)
  for (const [, palette] of palettes) {
    const color = (property: string) => luminance(palette.match(new RegExp(property + ': #([0-9a-f]{6})', 'u'))![1])
    for (const adjacent of ['--field', '--surface']) {
      const [light, dark] = [color('--field-border'), color(adjacent)].sort((a, b) => b - a)
      expect((light + 0.05) / (dark + 0.05)).toBeGreaterThanOrEqual(3)
    }
  }
})

it.each([['en', en], ['zh', zh]] as const)('exports the changed group in both %s report formats', (language, dictionary) => {
  const input = 'The review is on 2026-03-05.'
  const polished = 'The review is on 2026-03-06.'
  const locked = extractFacts(input)
  const check = checkConservation(input, polished, locked)
  const data = {
    input, polished, final: polished, locked, alignment: alignSentences(input, polished),
    rejected: new Set<number>(), before: diagnose(input), after: diagnose(polished),
    finalDiagnosis: diagnose(polished), polishedCheck: check, finalCheck: check, canned: false, language,
  }
  for (const format of ['md', 'html'] as const) {
    expect(makeReport(data, dictionary, format)).toContain(dictionary.changed + '\n2026-03-05 → 2026-03-06')
  }
})

it('exports Markdown with hundreds of thousands of backtick runs', () => {
  const input = '\x60 '.repeat(200_000) + '\n' + '\x60'.repeat(6)
  const check = checkConservation('', '', [])
  const diagnosis = diagnose('')
  const md = makeReport({
    input, polished: '', final: '', locked: [], alignment: alignSentences('', ''),
    rejected: new Set(), before: diagnosis, after: diagnosis, finalDiagnosis: diagnosis,
    polishedCheck: check, finalCheck: check, canned: false, language: 'en',
  }, en, 'md')
  const fence = '\x60'.repeat(7)
  expect(md).toContain(fence + '\n' + input + '\n' + fence)
})

it('locates a replacement even when an unchanged occurrence repeats the original value later', () => {
  const input = 'The review is on 2026-03-05. The backup is on 2026-03-05.'
  const output = 'The review is on 2026-03-06. The backup is on 2026-03-05.'
  expect(checkConservation(input, output, extractFacts(input))).toMatchObject({
    kept: [{ start: input.lastIndexOf('2026-03-05') }],
    changed: [{ before: { start: input.indexOf('2026-03-05') }, after: { text: '2026-03-06' } }],
    missing: [], added: [],
  })
})
