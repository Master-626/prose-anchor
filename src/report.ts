import { conservationGroups, type checkConservation } from './conservation'
import type { diagnose } from './diagnose'
import type { Alignment } from './diff'
import type { Fact } from './facts'
import type { Dictionary } from './i18n'
import { categories, type Language } from './rules'

type Conservation = ReturnType<typeof checkConservation>
type Report = {
  input: string; polished: string; final: string; locked: Fact[]; alignment: Alignment
  rejected: ReadonlySet<number>; before: ReturnType<typeof diagnose>; after: ReturnType<typeof diagnose>
  finalDiagnosis: ReturnType<typeof diagnose>; polishedCheck: Conservation; finalCheck: Conservation
  canned: boolean; language: Language
}

const escapeHtml = (text: string) => text.replace(/[&<>"']/gu, (char) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char)
function codeBlock(text: string) {
  let longest = 2
  for (const [run] of text.matchAll(/`+/gu)) longest = Math.max(longest, run.length)
  const fence = '`'.repeat(longest + 1)
  return fence + '\n' + text + '\n' + fence
}

export function makeReport(data: Report, t: Dictionary, format: 'md' | 'html') {
  const name = 'ProseAnchor · ' + t.report
  const sections: [string, string][] = [
    [t.draft, data.input], [t.polished, data.polished], [t.final, data.final],
  ]
  for (const [title, diagnosis] of [[t.analysis, data.before], [t.polishedAnalysis, data.after], [t.finalAnalysis, data.finalDiagnosis]] as const) {
    sections.push([title, `${t.heuristic}: ${diagnosis.score}/100\n` +
      categories.map((key) => `${t[key]}: ${diagnosis.counts[key]}`).join('\n')])
  }
  sections.push([t.lockedFacts, data.locked.map((fact) => fact.text).join('\n') || t.none])
  for (const [title, check] of [[t.polishedCheck, data.polishedCheck], [t.finalCheck, data.finalCheck]] as const) {
    sections.push([`${t.checks} · ${title}`, (check.pass ? t.pass : t.fail) + '\n\n' +
      conservationGroups(check).map(([label, facts]) => t[label] + '\n' + (facts.join('\n') || t.none)).join('\n\n')])
  }
  sections.push([t.decisions, data.alignment.edits.map((edit, index) => {
    const decision = edit.changed ? (data.rejected.has(index) ? t.rejected : t.accepted) : t.unchanged
    return `${index + 1}. ${decision}\n${t.original}: ${edit.before?.text ?? '—'}\n${t.polished}: ${edit.after?.text ?? '—'}`
  }).join('\n\n')])
  const note = [data.canned ? t.canned : '', t.disclaimer].filter(Boolean).join('\n')
  if (format === 'md') return '# ' + name + '\n\n' + note + '\n\n' +
    sections.map(([title, body]) => '## ' + title + '\n\n' + codeBlock(body)).join('\n\n') + '\n'
  return '<!doctype html><html lang="' + data.language + '"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' + escapeHtml(name) + '</title><style>body{font:1rem/1.55 system-ui;max-width:55rem;margin:2rem auto;padding:0 1rem}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}</style>' +
    '<h1>' + escapeHtml(name) + '</h1><pre>' + escapeHtml(note) + '</pre>' +
    sections.map(([title, body]) => '<section><h2>' + escapeHtml(title) + '</h2><pre>' + escapeHtml(body) + '</pre></section>').join('') + '</html>'
}

export function download(content: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
