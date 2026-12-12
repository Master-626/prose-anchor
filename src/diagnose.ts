import { categories, rules, type Category, type Language, type Rule } from './rules'

export function detectLanguage(text: string): Language {
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0
  return han > 0 && han * 3 >= latin ? 'zh' : 'en'
}

export type Match = { start: number; end: number; text: string; rule: Rule }

export function diagnose(text: string) {
  const language = detectLanguage(text)
  const matches: Match[] = []
  const counts = Object.fromEntries(categories.map((category) => [category, 0])) as Record<Category, number>
  let weight = 0
  for (const rule of rules.filter((item) => item.language === language || !/-(?:dash|bold|emoji)$/u.test(item.id))) {
    const found = [...text.matchAll(rule.pattern)]
    if ((rule.id.endsWith('-dash') || rule.id.endsWith('-bold')) && found.length < 2) continue
    for (const match of found) {
      const phrase = match[0].trim()
      const start = match.index + match[0].indexOf(phrase)
      matches.push({ start, end: start + phrase.length, text: phrase, rule })
      counts[rule.category]++
      weight += rule.weight
    }
  }
  matches.sort((a, b) => a.start - b.start || b.end - a.end)
  const length = text.match(/\p{Script=Han}|[\p{L}\p{N}]+/gu)?.length ?? 0
  return { language, matches, counts, score: Math.min(100, Math.round(100 * weight / Math.max(length, 12))) }
}
