import { Fragment, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { assemble } from './assemble'
import { checkConservation, conservationGroups } from './conservation'
import { demos } from './demo'
import { diagnose } from './diagnose'
import { alignSentences, wordDiff, type Edit } from './diff'
import { customFact, extractFacts, reconcileUnlocked, type Fact } from './facts'
import { clearHistory, deleteHistory, listHistory, saveHistory, type HistoryEntry } from './history'
import { dictionaries, type Dictionary } from './i18n'
import { buildRequest, polish, PolishError } from './providers'
import { download, makeReport } from './report'
import { categories, type Language } from './rules'
import { forgetKey, keyName, loadSettings, presets, sameCredential, saveSettings, type Mode, type Settings } from './settings'

function preference(key: string) {
  try { return localStorage.getItem('prose-anchor.' + key) } catch { return null }
}
function setPreference(key: string, value: string) {
  try { localStorage.setItem('prose-anchor.' + key, value) } catch { /* In-memory preference still applies. */ }
}

const iconPaths = {
  settings: 'M4 7h16M4 17h16M8 4v6m8 4v6',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
  moon: 'M20.9 13.4A9 9 0 0 1 10.6 3.1a9 9 0 1 0 10.3 10.3Z',
  spark: 'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2Z',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  scan: 'M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m13-5v3a2 2 0 0 1-2 2h-3M7 9h10M7 13h7M7 17h4',
  edit: 'M12 20H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h8m5 0 3 3m-1.5-4.5a2.1 2.1 0 0 1 3 3L13 15l-4 1 1-4Z',
  file: 'M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10Zm0 0v7h7M8 14h8m-8 3h5',
  history: 'M3 11a9 9 0 1 1 2.6 7.4M3 5v6h6m3-4v5l3 2',
  check: 'm5 12 4 4L19 6',
  plus: 'M5 12h14M12 5v14',
  info: 'M12 11v5m0-8h.01M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z',
  warning: 'M12 7v6m0 4h.01M10 3.9 2.8 17a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L14 3.9a2.3 2.3 0 0 0-4 0Z',
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  chevron: 'm6 9 6 6 6-6',
  close: 'm6 6 12 12M6 18 18 6',
  copy: 'M8 8h11a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2Zm8-3V4a1 1 0 0 0-1-1H5a2 2 0 0 0-2 2v10a1 1 0 0 0 1 1h1',
} as const

function Icon({ name, className }: { name: keyof typeof iconPaths; className?: string }) {
  return <svg className={className} aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={iconPaths[name]} /></svg>
}

function Logo() {
  return <svg aria-hidden="true" viewBox="0 0 48 48" width="42" height="42">
    <rect width="48" height="48" rx="12" fill="var(--logo)" />
    <path d="M18 11h12M24 11v25M16 21h16M9 28h6v6m24-6h-6v6M10 29q4 9 14 9t14-9"
      fill="none" stroke="var(--logo-ink)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}

function Hero({ t }: { t: Dictionary }) {
  return <div className="hero">
    <svg className="hero-art" aria-hidden="true" viewBox="0 0 440 288" fill="none">
      <circle className="hero-orbit" cx="288" cy="144" r="128" />
      <circle className="hero-orbit hero-orbit-dashed" cx="288" cy="144" r="106" />
      <circle className="hero-orbit" cx="288" cy="144" r="78" />
      <path className="hero-orbit" d="M288 0v288M126 144h314M198 54l180 180m-180 0L378 54" />
      <path className="hero-anchor" d="M269 93h38m-19 0v94m-29-56h58m-79 24h20v20m80-20h-20v20m-77-16q15 36 47 36t47-36" />
      <circle className="hero-node" cx="160" cy="144" r="3" /><circle className="hero-node" cx="288" cy="16" r="3" />
      <circle className="hero-node" cx="416" cy="144" r="3" /><circle className="hero-node" cx="288" cy="272" r="3" />
      <path className="hero-orbit" d="M104 112h22m-11-11v22m270 118h22m-11-11v22M51 167h42m-25 12h25" />
    </svg>
    <div className="hero-copy"><h1>{t.heading}</h1><p>{t.intro}</p></div>
    <ol className="steps" role="list" aria-label={t.workflow}>
      {[t.stepDiagnose, t.stepLock, t.stepReview].map((label, index) =>
        <li key={label}><span className="step-number" aria-hidden="true">0{index + 1}</span>
          <span>{label}</span>{index < 2 && <Icon name="arrow" className="step-arrow" />}
        </li>)}
    </ol>
  </div>
}

function EmptyState({ icon, children, detail }: {
  icon: keyof typeof iconPaths; children: string; detail?: string
}) {
  return <div className="empty-state"><span className="section-icon"><Icon name={icon} /></span>
    <div><p>{children}</p>{detail && <p className="muted">{detail}</p>}</div>
  </div>
}

type Diagnosis = ReturnType<typeof diagnose>
const moderateMin = 21
const moderateMax = 45

function Score({ result, t, context }: { result: Diagnosis; t: Dictionary; context?: string }) {
  const id = useId()
  const band = result.score < moderateMin ? 'low' : result.score <= moderateMax ? 'medium' : 'high'
  const zones = { low: t.scoreClean, medium: t.scoreModerate, high: t.scoreHeavy }
  return <>
    <div className={'score ' + band}>
      <div className="score-dial" aria-hidden="true">
        <svg viewBox="0 0 100 100" fill="none">
          <circle className="score-track" cx="50" cy="50" r="43" />
          {result.score > 0 && <circle className="score-fill" cx="50" cy="50" r="43" pathLength="100"
            strokeDasharray={`${result.score} ${100 - result.score}`} transform="rotate(-90 50 50)" />}
        </svg>
        <strong>{result.score}<small>/100</small></strong>
      </div>
      <div className="score-caption" aria-hidden="true">
        <strong className="score-zone" id={`${id}-zone`}>{zones[band]}</strong>
        <span>{t.heuristic}</span>
        <span id={`${id}-hint`}>{t.scoreHint}</span>
      </div>
      <meter className="visually-hidden" min={0} max={100} low={20.5} high={moderateMax} optimum={0}
        value={result.score} aria-label={context ? context + ' · ' + t.heuristic : t.heuristic}
        aria-describedby={`${id}-zone ${id}-hint`} />
    </div>
    <div className="count-list">
      {categories.map((key) => <div key={key} className={'category-row ' + key}>
        <span className="category-label"><i className="dot" aria-hidden="true" />{t[key]}</span>
        <b className={result.counts[key] === 0 ? 'zero-count' : undefined}>{result.counts[key]}</b>
      </div>)}
    </div>
  </>
}

function Highlights({ text, result, t }: { text: string; result: Diagnosis; t: Dictionary }) {
  const count = result.matches.length
  const boundaries = [...new Set([0, text.length, ...result.matches.flatMap((match) => [match.start, match.end])])].sort((a, b) => a - b)
  let nextMatch = 0
  let active: Diagnosis['matches'] = []
  return <details className="highlights" open>
    <summary><span className="summary-label"><Icon name="chevron" />{t.highlights}</span>
      <span className="hit-count">{count} {count === 1 ? t.hit : t.hits}</span></summary>
    <div className="details-content">{text ? <>
      {count > 0 && <ul className="highlight-legend" aria-hidden="true">
        {categories.map((key) => <li className={`category-label ${key}`} key={key}>
          <i className="dot" />{t[key]}
        </li>)}
      </ul>}
      <div className="marked-text" lang={result.language}>
        {boundaries.slice(0, -1).map((start, index) => {
          const end = boundaries[index + 1]
          active = active.filter((match) => match.end > start)
          while (nextMatch < count && result.matches[nextMatch].start <= start) active.push(result.matches[nextMatch++])
          const part = text.slice(start, end)
          return active.length ? <mark key={start} className={active[0].rule.category}
            title={active.map(({ rule }) => rule.explanation + ' ' + rule.suggestion).join('\n')}>{part}</mark> : <span key={start}>{part}</span>
        })}
      </div>
      {count > 0 ? <details className="match-list">
        <summary><Icon name="chevron" />{t.showDetails}</summary>
        <ul className="details-content" role="list">{result.matches.map(({ start, text, rule }) => <li key={rule.id + start}>
          <span className={'category-label ' + rule.category}><i className="dot" aria-hidden="true" />{t[rule.category]}</span> <strong>{text}</strong>
          <div lang={rule.language}>{rule.explanation} {rule.suggestion}</div>
        </li>)}</ul>
      </details> : <EmptyState icon="check">{t.noMatches}</EmptyState>}
    </> : <EmptyState icon="scan">{t.emptyAnalysis}</EmptyState>}</div>
  </details>
}

function FactChip({ text }: { text: string }) {
  return <span className="small-chip">{text.split(/(?<=[/?&#])(?=[^\s/])/u).map((part, index) =>
    <Fragment key={index}>{index > 0 && <wbr />}{part}</Fragment>)}</span>
}

function Conservation({ title, result, t }: { title: string; result: ReturnType<typeof checkConservation>; t: Dictionary }) {
  return <div className={'conservation ' + (result.pass ? 'pass' : 'fail')}>
    <div className="conservation-heading"><span className="section-icon"><Icon name={result.pass ? 'check' : 'warning'} /></span>
      <strong>{title} · {result.pass ? t.pass : t.fail}</strong></div>
    <dl>{conservationGroups(result)
      .map(([label, facts]) => <div key={label} className={`conservation-stat ${label}${facts.length ? ' populated' : ''}`}>
        <dt><i className="dot" aria-hidden="true" /><span>{t[label]} (<b>{facts.length}</b>)</span></dt>
        {facts.length ? <dd className="conservation-facts">
          {label !== 'kept' && <span aria-hidden="true" className="fact-group-label">{t[label]}</span>}
          {facts.map((fact, index) => <FactChip text={fact} key={index} />)}
        </dd> : <dd className="visually-hidden">{t.none}</dd>}
      </div>)}</dl>
  </div>
}

function SentenceDiff({ edit, rejected, t, draftLang, polishedLang }: {
  edit: Edit; rejected: boolean; t: Dictionary; draftLang: Language; polishedLang: Language
}) {
  if (!edit.changed) return <p className="diff-text" lang={polishedLang}>{edit.after?.text}</p>
  if (rejected) return <p className="diff-text">{edit.before
    ? <><small className="original-label">{t.original}</small>{' '}<span lang={draftLang}>{edit.before.text}</span></>
    : <small>{t.additionSkipped}</small>}</p>
  return <p className="diff-text">
    {edit.before?.text === edit.after?.text && <small>{t.format}</small>}
    {wordDiff(edit.before?.text ?? '', edit.after?.text ?? '').map((part, index) =>
      part.kind === 'added' ? <ins key={index} lang={polishedLang}>
        {/\S/u.test(part.text) && <Icon className="insertion-marker" name="plus" />}{part.text}
      </ins>
        : part.kind === 'removed' ? <del key={index} lang={draftLang}>{part.text}</del>
          : <span key={index} lang={polishedLang}>{part.text}</span>)}
  </p>
}

function SettingsDialog({ settings, t, onClose, onSave, onForget }: {
  settings: Settings; t: Dictionary; onClose: () => void; onSave: (value: Settings) => void; onForget: () => void
}) {
  const [value, setValue] = useState(settings)
  const [error, setError] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { dialog.current?.showModal() }, [])
  function submit(event: FormEvent) {
    event.preventDefault()
    const next = { ...value, key: value.key.trim(), model: value.model.trim(), base: value.base.trim() }
    if (next.key) {
      try { buildRequest(next, { system: '', user: '' }) } catch { setError(t.invalid); return }
    }
    onSave(next)
  }
  return <dialog ref={dialog} aria-labelledby="settings-title" onCancel={(event) => { event.preventDefault(); onClose() }}>
    <form onSubmit={submit}>
      <div className="panel-head dialog-head"><h2 id="settings-title"><span className="section-icon"><Icon name="settings" /></span>{t.settings}</h2>
        <button className="icon-button ghost" type="button" aria-label={t.close} title={t.close} onClick={onClose}><Icon name="close" /></button></div>
      <div className="settings-grid">
        <label>{t.preset}<select value="" onChange={(event) => {
          const preset = presets[event.target.value as keyof typeof presets]
          if (preset) setValue({ ...value, ...preset, key: '' })
        }}>
          <option value="">{t.customPreset}</option>
          <option value="openai">{t.compatible}</option><option value="deepseek">DeepSeek</option>
          <option value="openrouter">OpenRouter</option><option value="gemini">{t.gemini}</option>
          <option value="anthropic">{t.anthropic}</option>
        </select></label>
        <label>{t.provider}<select value={value.provider} onChange={(event) => {
          const provider = event.target.value as Settings['provider']
          setValue({ ...value, ...(provider === 'compatible' ? presets.openai : presets[provider]), key: '' })
        }}>
          <option value="compatible">{t.compatible}</option><option value="gemini">{t.gemini}</option>
          <option value="anthropic">{t.anthropic}</option>
        </select></label>
        {value.provider === 'compatible' && <label>{t.base}<input type="url" value={value.base}
          onChange={(event) => setValue({ ...value, base: event.target.value, key: '' })} /></label>}
        <label>{t.model}<input value={value.model} onChange={(event) => setValue({ ...value, model: event.target.value })} /></label>
      </div>
      <div className="credential-fields">
        <label>{t.key}<input type="password" autoComplete="off" value={value.key}
          onChange={(event) => setValue({ ...value, key: event.target.value })} /></label>
        <label className="checkbox"><input type="checkbox" checked={value.remember}
          onChange={(event) => setValue({ ...value, remember: event.target.checked })} />{t.remember}</label>
        <p className="muted">{t.keyHelp} {t.cors}</p>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="panel-head dialog-actions">
        <button className="ghost" type="button" onClick={() => { onForget(); setValue({ ...value, key: '', remember: false }) }}>{t.forget}</button>
        <button className="primary" type="submit">{t.save}</button>
      </div>
    </form>
  </dialog>
}

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [language, setLanguage] = useState<Language>(() => preference('language') === 'zh' ? 'zh' : 'en')
  const [theme, setTheme] = useState(() => {
    const saved = preference('theme')
    return saved === 'dark' || saved === 'light' ? saved : ''
  })
  const [input, setInput] = useState(() => settings.key ? '' : demos.en.draft)
  const [custom, setCustom] = useState<Fact[]>([])
  const [term, setTerm] = useState('')
  const [unlocked, setUnlocked] = useState(new Set<string>())
  const [mode, setMode] = useState<Mode>('keep')
  const [result, setResult] = useState<{ text: string; canned: boolean } | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [historyError, setHistoryError] = useState(false)
  const historyQueue = useRef(Promise.resolve())
  const [rejected, setRejected] = useState(new Set<number>())
  const latestCopy = useRef(0)
  const [copyNotice, setCopyNotice] = useState<{ decisions: ReadonlySet<number>; message: 'copied' | 'copyFailure' }>()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<keyof Dictionary | ''>('')
  const [httpStatus, setHttpStatus] = useState<number>()
  const controller = useRef<AbortController | null>(null)
  const settingsButton = useRef<HTMLButtonElement>(null)
  const t = dictionaries[language]

  useEffect(() => { document.documentElement.lang = language }, [language])
  useEffect(() => { document.documentElement.dataset.theme = theme }, [theme])
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    function syncCredentials(event: StorageEvent) {
      if (!settings.remember || event.storageArea !== localStorage || (event.key !== keyName && event.key !== null)) return
      const next = loadSettings()
      if (sameCredential(settings, next)) return
      controller.current?.abort()
      setSettings({ ...settings, key: '', remember: false })
      setSettingsOpen(false)
      setStatus('forgotten')
    }
    window.addEventListener('storage', syncCredentials)
    return () => window.removeEventListener('storage', syncCredentials)
  }, [settings])
  const before = useMemo(() => diagnose(input), [input])
  const facts = useMemo(() => [...extractFacts(input), ...custom], [input, custom])
  const locked = useMemo(() => facts.filter((fact) => !unlocked.has(fact.id)), [facts, unlocked])
  const alignment = useMemo(() => result ? alignSentences(input, result.text) : null, [input, result])
  const final = useMemo(() => alignment ? assemble(alignment, rejected) : '', [alignment, rejected])
  // Each decision or new review replaces the set, invalidating even a pending copy.
  const copyMessage = copyNotice?.decisions === rejected ? t[copyNotice.message] : ''
  const after = useMemo(() => result && diagnose(result.text), [result])
  const finalDiagnosis = useMemo(() => diagnose(final), [final])
  const polishedCheck = useMemo(() => result && checkConservation(input, result.text, locked), [input, result, locked])
  const finalCheck = useMemo(() => checkConservation(input, final, locked), [input, final, locked])
  const sample = Object.values(demos).find((demo) => demo.draft === input)

  function editInput(text: string) {
    setInput(text)
    setUnlocked((current) => reconcileUnlocked(input, text, facts, current))
    setResult(null)
    setRejected(new Set())
    setStatus('')
  }

  function loadDemo(lang: Language) {
    editInput(demos[lang].draft)
    setUnlocked(new Set())
    setCustom([])
    setStatus('loadComplete')
  }

  function updateHistory(action: () => Promise<HistoryEntry[]>) {
    historyQueue.current = historyQueue.current.then(async () => {
      try {
        setHistory(await action())
        setHistoryError(false)
      } catch {
        setHistoryError(true)
      }
    })
  }

  function showPolish(next: HistoryEntry['result']) {
    setResult(next)
    setRejected(new Set())
    setStatus('complete')
    updateHistory(() => saveHistory({ input, result: next, custom, unlocked: [...unlocked], mode }))
  }

  function openHistory(entry: HistoryEntry) {
    setInput(entry.input)
    setCustom(entry.custom)
    setUnlocked(new Set(entry.unlocked))
    setMode(entry.mode)
    setResult(entry.result)
    setRejected(new Set())
    setTerm('')
    setStatus('historyOpened')
  }

  async function run() {
    if (!input.trim() || controller.current) return
    setHttpStatus(undefined)
    if (!settings.key) {
      if (!sample) { setStatus('sampleRequired'); return }
      showPolish({ text: sample.polished, canned: true })
      return
    }
    if (settings.remember && !sameCredential(settings, loadSettings())) {
      setSettings({ ...settings, key: '', remember: false })
      setStatus('forgotten')
      return
    }
    const request = new AbortController()
    controller.current = request
    setBusy(true)
    setStatus('working')
    try {
      const text = await polish(settings, input, locked, mode, { signal: request.signal })
      showPolish({ text, canned: false })
    } catch (error) {
      if (error instanceof PolishError) {
        setStatus(error.code === 'provider' ? 'providerError' : error.code)
        setHttpStatus(error.status)
      } else setStatus('network')
    } finally {
      controller.current = null
      setBusy(false)
    }
  }

  function exportReport(format: 'md' | 'html') {
    if (!result || !alignment || !after || !polishedCheck) return
    download(makeReport({
      input, polished: result.text, final, locked, alignment, rejected, before, after,
      finalDiagnosis, polishedCheck, finalCheck, canned: result.canned, language,
    }, t, format), 'prose-anchor-report.' + format, format === 'html' ? 'text/html' : 'text/markdown')
  }

  function closeSettings() {
    setSettingsOpen(false)
    requestAnimationFrame(() => settingsButton.current?.focus())
  }

  return <>
    <header className="site-header"><div className="shell header-inner">
      <div className="brand"><Logo /><div><strong>ProseAnchor</strong><span>{t.tagline}</span></div></div>
      <div className="toolbar">
        <button aria-label={t.language} onClick={() => {
          const next = language === 'en' ? 'zh' : 'en'
          setLanguage(next)
          setPreference('language', next)
        }}>{language === 'en' ? '中文' : 'English'}</button>
        <button className="icon-button" aria-label={t.theme} title={t.theme} onClick={() => {
          const dark = theme ? theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches
          const next = dark ? 'light' : 'dark'
          setTheme(next)
          setPreference('theme', next)
        }}><Icon className="theme-moon" name="moon" /><Icon className="theme-sun" name="sun" /></button>
        <button ref={settingsButton} disabled={busy} onClick={() => setSettingsOpen(true)}><Icon name="settings" />{t.settings}</button>
      </div>
    </div></header>

    <main className="shell">
      <Hero t={t} />
      {!settings.key && <div className="demo-band">
        <div className="demo-copy"><span className="section-icon"><Icon name="spark" /></span>
          <div><strong>{t.demo}</strong><p>{t.demoNote}</p></div></div>
        <div className="actions"><button onClick={() => loadDemo('en')}>{t.sampleEn}</button>
          <button onClick={() => loadDemo('zh')}>{t.sampleZh}</button></div>
      </div>}
      <div className="workspace">
        <section className="panel editor">
          <div className="panel-head"><h2><span className="section-icon"><Icon name="file" /></span><label htmlFor="draft">{t.draft}</label></h2>
            <span className="language-badge" aria-label={before.language === 'en' ? 'English' : '中文'}>{before.language.toUpperCase()}</span></div>
          <p className="muted" id="draft-help">{t.draftHelp}</p>
          <textarea id="draft" aria-describedby="draft-help" lang={before.language} value={input} disabled={busy}
            placeholder={t.placeholder} onChange={(event) => editInput(event.target.value)} />
          <Highlights text={input} result={before} t={t} />
        </section>
        <aside className="panel diagnosis" aria-label={t.analysis}>
          <h2><span className="section-icon"><Icon name="scan" /></span>{t.analysis}</h2><Score result={before} t={t} />
        </aside>
      </div>

      <section className="panel fact-panel">
        <h2><span className="section-icon"><Icon name="lock" /></span>{t.lockedFacts}</h2>
        <p className="fact-help"><Icon name="info" /><span>{t.lockHelp}</span></p>
        <div className="fact-list">
          {facts.length ? facts.map((fact) => {
            const isLocked = !unlocked.has(fact.id)
            return <button className="fact" key={fact.id} type="button" disabled={busy} aria-pressed={isLocked}
              aria-label={t[fact.kind] + ' · ' + fact.text} title={t[fact.kind] + ' · ' + (isLocked ? t.locked : t.unlocked)}
              onClick={() => setUnlocked((current) => {
                const next = new Set(current)
                if (next.has(fact.id)) next.delete(fact.id)
                else next.add(fact.id)
                return next
              })}><span className="fact-icon">{isLocked && <Icon name="check" />}</span><span>{fact.text}</span></button>
          }) : <EmptyState icon="lock">{t.noneFacts}</EmptyState>}
        </div>
        <form className="actions term-form" onSubmit={(event) => {
          event.preventDefault()
          const value = term.trim()
          if (!value) return
          const fact = customFact(value)
          setCustom((current) => current.some((entry) => entry.id === fact.id) ? current : [...current, fact])
          setUnlocked((current) => new Set([...current].filter((id) => id !== fact.id)))
          setTerm('')
        }}>
          <input aria-label={t.custom} placeholder={t.termPlaceholder} value={term} disabled={busy} onChange={(event) => setTerm(event.target.value)} />
          <button type="submit" disabled={busy || !term.trim()}>{t.add}</button>
        </form>
      </section>

      <div className="run-bar">
        <label>{t.mode}<select value={mode} disabled={busy} onChange={(event) => setMode(event.target.value as Mode)}>
          <option value="keep">{t.keep}</option><option value="concise">{t.concise}</option><option value="formal">{t.formal}</option>
        </select></label>
        <div className="actions">
          {busy && <button onClick={() => controller.current?.abort()}>{t.cancel}</button>}
          <button className="primary" disabled={busy || !input.trim()} onClick={run}>
            <Icon name="spark" />{settings.key ? t.polish : t.runSample}
          </button>
        </div>
        <p className="status" role="status">{status && t[status]}{status === 'providerError' && httpStatus ? ' (HTTP ' + httpStatus + ')' : ''}</p>
      </div>
      <details className="panel history" onToggle={(event) => {
        if (event.currentTarget.open) updateHistory(listHistory)
      }}>
        <summary><span className="summary-label"><span className="section-icon"><Icon name="history" /></span>{t.history}</span>
          <Icon name="chevron" /></summary>
        <div className="details-content history-content">
          <p className="muted">{t.historyPrivacy}</p>
          {historyError && <p role="alert">{t.historyError}</p>}
          {history.length > 0 ? <>
            <ul role="list">{history.map((entry) => {
              const label = entry.input.trim().replace(/\s+/gu, ' ').slice(0, 80)
              return <li key={entry.id}>
                <p>{label} · <time dateTime={new Date(entry.savedAt).toISOString()}>
                  {new Date(entry.savedAt).toLocaleString(language)}
                </time></p>
                <div className="actions">
                  <button disabled={busy} aria-label={t.historyOpen + ' · ' + label}
                    onClick={() => openHistory(entry)}>{t.historyOpen}</button>
                  <button className="ghost" aria-label={t.historyDelete + ' · ' + label}
                    onClick={() => updateHistory(() => deleteHistory(entry.id))}>{t.historyDelete}</button>
                </div>
              </li>
            })}</ul>
            <button className="ghost" onClick={() => updateHistory(clearHistory)}>{t.historyClear}</button>
          </> : <EmptyState icon="history">{t.historyEmpty}</EmptyState>}
        </div>
      </details>
      {result && alignment && after && polishedCheck ? <>
        <section className="panel review">
          <div className="panel-head"><h2><span className="section-icon"><Icon name="edit" /></span>{t.review}</h2>
            <div className="actions">
              <button className="decision-action decision-accept" onClick={() => setRejected(new Set())}><Icon name="check" />{t.acceptAll}</button>
              <button className="decision-action decision-reject"
                onClick={() => setRejected(new Set(alignment.edits.flatMap((edit, index) => edit.changed ? [index] : [])))}><Icon name="close" />{t.rejectAll}</button>
            </div>
          </div>
          <p className="muted">{t.reviewHelp}</p>
          {result.canned && <p className="sample-label">{t.canned}</p>}
          <Conservation title={t.polishedCheck} result={polishedCheck} t={t} />
          <div className="review-scores"><div className="score-card"><h3>{t.analysis}</h3><Score result={before} t={t} context={t.analysis} /></div>
            <span className="score-arrow"><Icon name="arrow" /></span>
            <div className="score-card"><h3>{t.polishedAnalysis}</h3><Score result={after} t={t} context={t.polishedAnalysis} /></div></div>
          <ol className="edits" role="list" aria-label={t.changes}>
            {alignment.edits.map((edit, index) => {
              const isRejected = rejected.has(index)
              const state = edit.changed ? (isRejected ? 'rejected' : 'accepted') : 'unchanged'
              return <li key={index} className={state}>
                <span className="edit-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
                <SentenceDiff edit={edit} rejected={isRejected} t={t} draftLang={before.language} polishedLang={after.language} />
                {edit.changed && <div className="edit-toggle">
                  <button aria-pressed={!isRejected} aria-label={t.accept + ' ' + (index + 1)}
                    onClick={() => setRejected((current) => new Set([...current].filter((item) => item !== index)))}><Icon name="check" />{t.accept}</button>
                  <button aria-pressed={isRejected} aria-label={t.reject + ' ' + (index + 1)}
                    onClick={() => setRejected((current) => new Set([...current, index]))}><Icon name="close" />{t.reject}</button>
                </div>}
              </li>
            })}
          </ol>
        </section>
        <section className="panel final-panel">
          <h2><span className="section-icon"><Icon name="file" /></span>{t.final}</h2>
          <Conservation title={t.finalCheck} result={finalCheck} t={t} />
          <textarea aria-label={t.final} lang={finalDiagnosis.language} readOnly value={final} />
          <div className="actions export-actions">
            <button className="primary" onClick={async () => {
              const request = ++latestCopy.current
              let message: 'copied' | 'copyFailure' = 'copied'
              try { await navigator.clipboard.writeText(final) }
              catch { message = 'copyFailure' }
              if (request === latestCopy.current) setCopyNotice({ decisions: rejected, message })
            }}><Icon name="copy" />{t.copy}</button>
            <button onClick={() => download(final, 'prose-anchor.txt', 'text/plain')}>{t.downloadTxt}</button>
            <button onClick={() => download(final, 'prose-anchor.md', 'text/markdown')}>{t.downloadMd}</button>
            <button className="ghost" onClick={() => exportReport('md')}>{t.reportMd}</button>
            <button className="ghost" onClick={() => exportReport('html')}>{t.reportHtml}</button>
          </div>
          <p role="status" className={copyMessage ? 'muted' : undefined}>{copyMessage}</p>
          <details className="final-diagnosis">
            <summary><span className="summary-label"><Icon name="chevron" />{t.showFinalDiagnosis}</span>
              <span className="hit-count">{finalDiagnosis.score}/100</span></summary>
            <div className="details-content"><Score result={finalDiagnosis} t={t} context={t.finalAnalysis} /></div>
          </details>
        </section>
      </> : <div className="review-empty"><EmptyState icon="edit" detail={t.reviewEmptyHelp}>{t.reviewEmpty}</EmptyState></div>}
    </main>
    <footer className="site-footer"><div className="shell footer-inner">
      <div className="brand"><Logo /><strong>ProseAnchor</strong></div>
      <div><p>{t.privacy}</p><p>{t.disclaimer} {t.affiliation}</p></div>
    </div></footer>
    {settingsOpen && <SettingsDialog settings={settings} t={t} onClose={closeSettings}
      onSave={(next) => {
        setSettings(next)
        try { saveSettings(next); setStatus('saved') } catch {
          setSettings({ ...next, remember: false })
          setStatus('storage')
        }
        closeSettings()
      }} onForget={() => {
        setSettings({ ...settings, key: '', remember: false })
        try { forgetKey(); setStatus('forgotten') } catch { setStatus('storage') }
      }} />}
  </>
}
