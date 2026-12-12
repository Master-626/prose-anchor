import type { Alignment } from './diff'

const paragraph = /\r?\n[ \t]*\r?\n/u

export function assemble(alignment: Alignment, rejected: ReadonlySet<number>) {
  const { edits, beforeTail, afterTail } = alignment
  if (!rejected.size) return edits.map(({ after }) => after ? after.before + after.text : '').join('') + afterTail
  if (edits.every((edit, index) => !edit.changed || rejected.has(index))) {
    return edits.map(({ before }) => before ? before.before + before.text : '').join('') + beforeTail
  }
  let text = ''
  const skipped = { before: '', after: '' }
  for (const [index, edit] of edits.entries()) {
    const reject = rejected.has(index)
    const selected = reject ? edit.before : edit.after
    if (!selected) {
      const separator = (reject ? edit.after : edit.before)?.before ?? ''
      if (paragraph.test(separator)) skipped[reject ? 'after' : 'before'] = separator
      continue
    }
    let separator = selected.before
    if (!text && index > 0) separator = (reject ? edits.find((row) => row.before)?.before : edits.find((row) => row.after)?.after)?.before ?? ''
    if (text && !paragraph.test(separator)) separator = skipped.after || (reject ? skipped.before : '') || separator
    if (text && !separator && /[\p{Script=Latin}\p{N}.!?]["'”’»」』）》)\]]*$/u.test(text) &&
      /^[\p{Script=Latin}\p{N}]/u.test(selected.text)) separator = ' '
    text += separator + selected.text
    skipped.before = ''
    skipped.after = ''
  }
  return text + (rejected.has(edits.length - 1) ? beforeTail : afterTail)
}
