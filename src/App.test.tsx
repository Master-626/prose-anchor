import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import App from './App'
import { demos } from './demo'
import { diagnose } from './diagnose'
import { listHistory } from './history'
import { splitSentences } from './sentences'
import { defaults, keyName, saveSettings } from './settings'

beforeEach(() => vi.stubGlobal('indexedDB', new IDBFactory()))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
  sessionStorage.clear()
})

it('shows the workflow in both languages and exposes the native diagnosis meter', () => {
  render(<App />)
  const steps = within(screen.getByRole('list', { name: 'Editing workflow' }))
  expect(steps.getAllByRole('listitem')).toHaveLength(3)
  for (const label of ['Diagnose', 'Lock facts', 'Review']) expect(steps.getByText(label)).toBeTruthy()
  expect(steps.queryByRole('button')).toBeNull()
  expect(screen.getByRole('meter', {
    name: 'Slop score · rough local heuristic', description: 'Moderate Lower is better',
  })).toHaveProperty('value', diagnose(demos.en.draft).score)
  expect(screen.getByText('Moderate')).toBeTruthy()
  expect(screen.getByText('Lower is better')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Interface language' }))
  const chineseSteps = within(screen.getByRole('list', { name: '编辑流程' }))
  for (const label of ['诊断', '锁定事实', '审阅']) expect(chineseSteps.getByText(label)).toBeTruthy()
  expect(screen.getByRole('meter', { name: '套话评分 · 本地规则粗略估算', description: '中等 分数越低越好' })).toBeTruthy()
  expect(screen.getByText('中等')).toBeTruthy()
  expect(screen.getByText('分数越低越好')).toBeTruthy()
})

it('renders the six highlight categories in both languages without duplicating the diagnosis in the accessibility tree', () => {
  const { container } = render(<App />)
  const legend = container.querySelector('.highlight-legend')!
  expect(legend.getAttribute('aria-hidden')).toBe('true')
  const labels = () => Array.from(legend.children, (item) => item.textContent)
  expect(labels()).toEqual(['Stock phrases', 'Transitions', 'Recaps', 'Filler', 'Punctuation habits', 'Intensifiers'])
  fireEvent.click(screen.getByRole('button', { name: 'Interface language' }))
  expect(labels()).toEqual(['惯用套话', '机械衔接', '重复总结', '冗余表达', '标点习惯', '泛化程度词'])
})

it('uses the singular highlight count for one match and updates it with the interface language', () => {
  render(<App />)
  const draft = screen.getByLabelText('Draft')
  fireEvent.change(draft, { target: { value: 'Very clear.' } })
  expect(screen.getByText('1 match')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Interface language' }))
  expect(screen.getByText('1 处匹配')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '界面语言' }))
  fireEvent.change(draft, { target: { value: 'Really very clear.' } })
  expect(screen.getByText('2 matches')).toBeTruthy()
  fireEvent.change(draft, { target: { value: '' } })
  expect(screen.getByText('0 matches')).toBeTruthy()
})

it('draws no filled arc at zero and a full arc at 100', () => {
  const { container } = render(<App />)
  const draft = screen.getByLabelText('Draft')
  fireEvent.change(draft, { target: { value: 'The pilot ended.' } })
  expect(screen.getByRole('meter')).toHaveProperty('value', 0)
  expect(container.querySelector('.score-track')).toBeTruthy()
  expect(container.querySelector('.score-fill')).toBeNull()
  fireEvent.change(draft, { target: { value: 'very '.repeat(12) } })
  expect(screen.getByRole('meter')).toHaveProperty('value', 100)
  expect(container.querySelector('.score-fill')?.getAttribute('stroke-dasharray')).toBe('100 0')
})

it.each([[20, 'Clean'], [21, 'Moderate'], [45, 'Moderate'], [46, 'Heavy']] as const)(
  'keeps the dial and native meter in the same zone at %i', (score, zone) => {
    render(<App />)
    // Each “very” contributes one point in a 100-word draft.
    const value = 'very '.repeat(score) + 'clear '.repeat(100 - score)
    fireEvent.change(screen.getByLabelText('Draft'), { target: { value } })
    const meter = screen.getByRole('meter', { description: zone + ' Lower is better' })
    expect(meter).toMatchObject({ value: score, low: 20.5, high: 45, optimum: 0 })
    expect(screen.getByText(zone)).toBeTruthy()
  },
)

it('reports the clean and heavy score zones when the draft changes', () => {
  const { container } = render(<App />)
  const draft = screen.getByLabelText('Draft')
  fireEvent.change(draft, { target: { value: 'The pilot ended.' } })
  expect(screen.getByText('Clean')).toBeTruthy()
  expect(container.querySelector('.highlight-legend')).toBeNull()
  fireEvent.change(draft, { target: { value: 'Firstly, secondly, thirdly.' } })
  expect(screen.getByText('Heavy')).toBeTruthy()
  expect(container.querySelector('.highlight-legend')).toBeTruthy()
})

it('distinguishes the review meters and keeps the text language separate from the interface', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '中文示例' }))
  fireEvent.click(screen.getByRole('button', { name: 'Polish sample' }))
  expect(screen.getByRole('meter', { name: /Draft diagnosis · Slop score/u })).toHaveProperty('value', diagnose(demos.zh.draft).score)
  expect(screen.getByRole('meter', { name: /Polished diagnosis · Slop score/u })).toHaveProperty('value', 0)
  expect(screen.getByLabelText('Final text').lang).toBe('zh')
  const edits = within(screen.getByRole('list', { name: 'Sentence changes' }))
  expect(edits.getAllByRole('deletion')[0].lang).toBe('zh')
  fireEvent.click(edits.getByRole('button', { name: 'Reject 1' }))
  expect(edits.getByText(splitSentences(demos.zh.draft).sentences[0].text).lang).toBe('zh')
  fireEvent.click(screen.getByRole('button', { name: 'Interface language' }))
  expect(screen.getByRole('meter', { name: /润色稿诊断 · 套话评分/u })).toHaveProperty('value', 0)
})

it('updates the final diagnosis after individual and bulk decisions in both interfaces', () => {
  render(<App />)
  expect(screen.queryByText('View final diagnosis')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Polish sample' }))
  const summary = screen.getByText('View final diagnosis')
  const details = summary.closest('details')!
  expect(details.open).toBe(false)
  expect(summary.closest('summary')?.textContent).toContain('0/100')
  fireEvent.click(summary)
  expect(details.open).toBe(true)
  const diagnosis = within(details)
  expect(diagnosis.getByRole('meter', { name: /Final diagnosis/u, description: 'Clean Lower is better' })).toHaveProperty('value', 0)
  fireEvent.click(screen.getByRole('button', { name: 'Reject 1' }))
  const final = screen.getByLabelText<HTMLTextAreaElement>('Final text')
  const score = diagnose(final.value).score
  expect(diagnosis.getByRole('meter')).toHaveProperty('value', score)
  expect(summary.closest('summary')?.textContent).toContain(score + '/100')
  expect(diagnosis.getByText('Stock phrases').nextElementSibling?.textContent).toBe('2')
  fireEvent.click(screen.getByRole('button', { name: 'Interface language' }))
  expect(diagnosis.getByText('查看终稿诊断')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '全部拒绝' }))
  expect(diagnosis.getByRole('meter', { name: /终稿诊断/u, description: '中等 分数越低越好' }))
    .toHaveProperty('value', diagnose(demos.en.draft).score)
  fireEvent.click(screen.getByRole('button', { name: '全部接受' }))
  expect(diagnosis.getByRole('meter')).toHaveProperty('value', 0)
  expect(diagnosis.getByText('惯用套话').nextElementSibling?.textContent).toBe('0')
})

it('clears copy feedback when decisions change, even if a copy is still pending', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Polish sample' }))
  const copy = screen.getByRole('button', { name: 'Copy' })
  fireEvent.click(copy)
  expect(await screen.findByText('Final text copied.')).toBeTruthy()
  expect(writeText).toHaveBeenCalledWith(demos.en.polished)
  fireEvent.click(screen.getByRole('button', { name: 'Reject 1' }))
  expect(screen.queryAllByText('Final text copied.')).toHaveLength(0)

  await act(async () => {
    fireEvent.click(copy)
    fireEvent.click(screen.getByRole('button', { name: 'Accept all' }))
  })
  expect(screen.queryAllByText('Final text copied.')).toHaveLength(0)
})

it.each([
  { changeDecision: true, finishFirst: 'resolve' },
  { changeDecision: false, finishFirst: 'reject' },
] as const)('keeps newer copy feedback when the first write settles last ($finishFirst, changeDecision=$changeDecision)', async ({ changeDecision, finishFirst }) => {
  const pending: { resolve: () => void; reject: () => void }[] = []
  const writeText = vi.fn(() => new Promise<void>((resolve, reject) => pending.push({ resolve, reject })))
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Polish sample' }))
  const copy = screen.getByRole('button', { name: 'Copy' })
  fireEvent.click(copy)
  if (changeDecision) fireEvent.click(screen.getByRole('button', { name: 'Reject 1' }))
  fireEvent.click(copy)

  await act(async () => pending[1].resolve())
  expect(screen.getByText('Final text copied.')).toBeTruthy()
  await act(async () => pending[0][finishFirst]())
  expect(screen.getByText('Final text copied.')).toBeTruthy()
})

it('runs the complete keyless English demo and allows rejecting every edit', () => {
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  render(<App />)
  expect(screen.getByText('Demo mode')).toBeTruthy()
  expect(screen.getByLabelText('Draft')).toHaveProperty('value', demos.en.draft)
  expect(screen.getByRole('button', { name: 'Percentage · 18%' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: 'Polish sample' }))
  expect(screen.getByText('Canned sample · no model was called')).toBeTruthy()
  expect(screen.getByLabelText('Final text')).toHaveProperty('value', demos.en.polished)
  expect(screen.getAllByText(/conservation check passed/i)).toHaveLength(2)

  const edits = within(screen.getByRole('list', { name: 'Sentence changes' }))
  const firstEdit = edits.getAllByRole('listitem')[0]
  const accept = within(firstEdit).getByRole('button', { name: 'Accept 1' })
  const reject = within(firstEdit).getByRole('button', { name: 'Reject 1' })
  expect(accept.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(reject)
  expect(reject.getAttribute('aria-pressed')).toBe('true')
  expect(firstEdit.classList.contains('rejected')).toBe(true)
  expect(within(firstEdit).getByText('Original')).toBeTruthy()
  expect(within(firstEdit).getByText(splitSentences(demos.en.draft).sentences[0].text)).toBeTruthy()
  expect(firstEdit.querySelector('del, ins')).toBeNull()
  fireEvent.click(accept)
  expect(accept.getAttribute('aria-pressed')).toBe('true')
  expect(firstEdit.querySelector('del')).toBeTruthy()
  expect(firstEdit.querySelector('ins svg')?.getAttribute('aria-hidden')).toBe('true')

  fireEvent.click(screen.getByRole('button', { name: 'Reject all' }))
  expect(screen.getByLabelText('Final text')).toHaveProperty('value', demos.en.draft)
  expect(fetcher).not.toHaveBeenCalled()
})

it('switches the interface, loads the Chinese demo, and checks custom locks', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Interface language' }))
  fireEvent.click(screen.getByRole('button', { name: '中文示例' }))
  expect(screen.getByLabelText('原稿')).toHaveProperty('value', demos.zh.draft)
  fireEvent.change(screen.getByLabelText('自定义锁定词'), { target: { value: '综上所述' } })
  fireEvent.click(screen.getByRole('button', { name: '添加' }))
  fireEvent.click(screen.getByRole('button', { name: '润色示例' }))
  expect(screen.getAllByText(/事实保留检查发现差异/)).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: '自定义锁定词 · 综上所述' }))
  expect(screen.getAllByText(/事实保留检查通过/)).toHaveLength(2)
  expect(localStorage.getItem('prose-anchor.language')).toBe('zh')
})

it('preserves one unlocked occurrence through trailing and offset edits and relocks changed values', () => {
  const input = 'It rose 18%. Later it rose 18%.'
  render(<App />)
  const draft = screen.getByLabelText('Draft')
  const chips = () => screen.getAllByRole('button', { name: 'Percentage · 18%' })
  fireEvent.change(draft, { target: { value: input } })
  fireEvent.click(chips()[1])
  fireEvent.change(draft, { target: { value: input + ' ' } })
  fireEvent.change(draft, { target: { value: 'Earlier: ' + input + ' ' } })
  expect(chips().map((chip) => chip.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
  fireEvent.change(draft, { target: { value: 'Earlier: It rose 18%. Later it rose 19%. ' } })
  expect(screen.getByRole('button', { name: 'Percentage · 19%' }).getAttribute('aria-pressed')).toBe('true')
})

it('shows a per-mille figure as a toggleable number lock in both interface languages', () => {
  render(<App />)
  fireEvent.change(screen.getByLabelText('Draft'), { target: { value: 'The rate is 2.5‰.' } })
  const lock = screen.getByRole('button', { name: 'Number · 2.5‰' })
  expect(lock.getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(lock)
  fireEvent.click(screen.getByRole('button', { name: 'Interface language' }))
  expect(screen.getByRole('button', { name: '数字 · 2.5‰' }).getAttribute('aria-pressed')).toBe('false')
})

it.each([true, false])('invalidates a forgotten remembered key (storage event delivered: %s)', (notify) => {
  const fetcher = vi.fn()
  vi.stubGlobal('fetch', fetcher)
  saveSettings({ ...defaults, key: 'remembered-test-key', remember: true })
  render(<App />)
  fireEvent.change(screen.getByLabelText('Draft'), { target: { value: 'First. Second.' } })
  localStorage.removeItem(keyName)
  if (notify) {
    act(() => window.dispatchEvent(new StorageEvent('storage', { key: keyName, storageArea: localStorage })))
  } else {
    fireEvent.click(screen.getByRole('button', { name: 'Polish draft' }))
  }
  expect(screen.getByText('Demo mode')).toBeTruthy()
  expect(fetcher).not.toHaveBeenCalled()
})

it('keeps a tab-only key when another tab forgets its remembered key', () => {
  saveSettings({ ...defaults, key: 'session-test-key' })
  render(<App />)
  act(() => window.dispatchEvent(new StorageEvent('storage', { key: keyName, storageArea: localStorage })))
  expect(screen.getByRole('button', { name: 'Polish draft' })).toBeTruthy()
})

it('shows paired changes in both UI languages', async () => {
  saveSettings({ ...defaults, key: 'session-test-key' })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
    choices: [{ finish_reason: 'stop', message: { content: 'As planned, the review is on 2026-03-06.' } }],
  }))))
  render(<App />)
  fireEvent.change(screen.getByLabelText('Draft'), { target: { value: 'As planned,the review is on 2026-03-05.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Polish draft' }))
  const stats = (label: string) => screen.getAllByRole('term').filter((term) => term.textContent === label)
  await waitFor(() => expect(stats('Changed (1)')).toHaveLength(2))
  const space = screen.getAllByRole('insertion').find((part) => part.textContent === ' ')
  expect(space?.querySelector('.insertion-marker')).toBeNull()
  expect(screen.getAllByText('2026-03-05 → 2026-03-06')).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: 'Interface language' }))
  expect(stats('已修改 (1)')).toHaveLength(2)
})

it('saves, reopens, deletes, and clears polished sessions in browser history', async () => {
  const first = render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Percentage · 18%' }))
  fireEvent.click(screen.getByRole('button', { name: 'Polish sample' }))
  fireEvent.click(screen.getByRole('button', { name: '中文示例' }))
  fireEvent.click(screen.getByRole('button', { name: 'Polish sample' }))
  await waitFor(async () => expect(await listHistory()).toHaveLength(2))
  first.unmount()

  render(<App />)
  fireEvent.click(screen.getByText('Local history'))
  const entries = await screen.findAllByRole('button', { name: /^Open ·/u })
  expect(entries).toHaveLength(2)
  fireEvent.click(entries.find((button) => button.getAttribute('aria-label')?.includes("In today's"))!)
  expect(screen.getByLabelText('Draft')).toHaveProperty('value', demos.en.draft)
  expect(screen.getByLabelText('Final text')).toHaveProperty('value', demos.en.polished)
  expect(screen.getByRole('button', { name: 'Percentage · 18%' }).getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(screen.getAllByRole('button', { name: /^Delete ·/u })[0])
  await waitFor(() => expect(screen.getAllByRole('button', { name: /^Open ·/u })).toHaveLength(1))
  fireEvent.click(screen.getByRole('button', { name: 'Clear history' }))
  expect(await screen.findByText('No saved sessions.')).toBeTruthy()
  expect(await listHistory()).toEqual([])
})

it('reports a truncated provider response without opening review or saving history', async () => {
  saveSettings({ ...defaults, key: 'session-test-key' })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
    choices: [{ finish_reason: 'length', message: { content: 'First.' } }],
  }))))
  render(<App />)
  fireEvent.change(screen.getByLabelText('Draft'), { target: { value: 'First. Second.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Polish draft' }))
  expect(await screen.findByText(/provider stopped before completing the rewrite/u)).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Sentence review' })).toBeNull()
  expect(await listHistory()).toEqual([])
})
