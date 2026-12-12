import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { assemble } from './assemble'
import { checkConservation, conservationGroups } from './conservation'
import { demos } from './demo'
import { diagnose } from './diagnose'
import { alignSentences, wordDiff } from './diff'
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

function Icon({ name }: { name: 'settings' | 'theme' | 'spark' | 'lock' }) {
  const paths = {
    settings: 'M4 7h16M4 17h16M8 4v6m8 4v6',
    theme: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5m-11 11L5 19M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10Z',
    spark: 'M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6L12 2Z',
    lock: 'M7 10V7a5 5 0 0 1 10 0v3M5 10h14v11H5zM12 14v3',
  }
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none"
    stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
}

function Logo() {
  return <svg aria-hidden="true" viewBox="0 0 48 48" width="42" height="42">
    <rect width="48" height="48" rx="12" fill="var(--logo)" />
    <path d="M18 11h12M24 11v25M16 21h16M9 28h6v6m24-6h-6v6M10 29q4 9 14 9t14-9"
      fill="none" stroke="#f2fff7" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}

type Diagnosis = ReturnType<typeof diagnose>
function Score({ result, t }: { result: Diagnosis; t: Dictionary }) {
  return <>
    <div className="score"><strong>{result.score}<small>/100</small></strong><span>{t.heuristic}</span></div>
    <meter min={0} max={100} value={result.score} aria-label={t.heuristic} />
    <div className="count-list">
      {categories.map((key) => <div key={key}><span><i className={'dot ' + key} />{t[key]}</span><b>{result.counts[key]}</b></div>)}
    </div>
  </>
}

function Highlights({ text, result, t }: { text: string; result: Diagnosis; t: Dictionary }) {
  const boundaries = [...new Set([0, text.length, ...result.matches.flatMap((match) => [match.start, match.end])])].sort((a, b) => a - b)
  let nextMatch = 0
  let active: Diagnosis['matches'] = []
  return <details className="highlights" open>
    <summary>{t.highlights} <span>{result.matches.length} {t.hits}</span></summary>
    {text ? <>
      <div className="marked-text" lang={result.language}>
        {boundaries.slice(0, -1).map((start, index) => {
          const end = boundaries[index + 1]
          active = active.filter((match) => match.end > start)
          while (nextMatch < result.matches.length && result.matches[nextMatch].start <= start) active.push(result.matches[nextMatch++])
          const part = text.slice(start, end)
          return active.length ? <mark key={start} className={active[0].rule.category}
            title={active.map(({ rule }) => rule.explanation + ' ' + rule.suggestion).join('\n')}>{part}</mark> : <span key={start}>{part}</span>
        })}
      </div>
      {result.matches.length > 0 ? <details className="match-list">
        <summary>{t.showDetails}</summary>
        <ul>{result.matches.map(({ start, text, rule }) => <li key={rule.id + start}>
          <span className={'category-chip ' + rule.category}>{t[rule.category]}</span> <strong>{text}</strong>
          <div lang={rule.language}>{rule.explanation} {rule.suggestion}</div>
        </li>)}</ul>
      </details> : <p className="muted">{t.noMatches}</p>}
    </> : <p className="muted">{t.emptyAnalysis}</p>}
  </details>
}

function Conservation({ title, result, t }: { title: string; result: ReturnType<typeof checkConservation>; t: Dictionary }) {
  return <div className={'conservation ' + (result.pass ? 'pass' : 'fail')}>
    <strong>{result.pass ? '✓' : '!'} {title} · {result.pass ? t.pass : t.fail}</strong>
    <dl>{conservationGroups(result)
      .map(([label, facts]) => <div key={label}><dt>{t[label]} ({facts.length})</dt>
        <dd>{facts.length ? facts.map((fact, index) => <span className="small-chip" key={index}>{fact}</span>) : t.none}</dd></div>)}</dl>
  </div>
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
      <div className="panel-head"><h2 id="settings-title">{t.settings}</h2><button type="button" onClick={onClose}>{t.close}</button></div>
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
      <label>{t.key}<input type="password" autoComplete="off" value={value.key}
        onChange={(event) => setValue({ ...value, key: event.target.value })} /></label>
      <label className="checkbox"><input type="checkbox" checked={value.remember}
        onChange={(event) => setValue({ ...value, remember: event.target.checked })} />{t.remember}</label>
      <p className="muted">{t.keyHelp} {t.cors}</p>
      {error && <p role="alert">{error}</p>}
      <div className="panel-head">
        <button type="button" onClick={() => { onForget(); setValue({ ...value, key: '', remember: false }) }}>{t.forget}</button>
        <button className="primary" type="submit">{t.save}</button>
      </div>
    </form>
  </dialog>
}

export default function App() {
  const [settings, setSettings] = useState(loadSettings)
  const [language, setLanguage] = useState<Language>(() => preference('language') === 'zh' ? 'zh' : 'en')
  const [theme, setTheme] = useState(() => preference('theme') ?? '')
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
        }}><Icon name="theme" /></button>
        <button ref={settingsButton} disabled={busy} onClick={() => setSettingsOpen(true)}><Icon name="settings" />{t.settings}</button>
      </div>
    </div></header>

    <main className="shell">
      <div className="hero"><h1>{t.heading}</h1><p>{t.intro}</p></div>
      {!settings.key && <div className="demo-band">
        <div><strong><Icon name="spark" />{t.demo}</strong><span>{t.demoNote}</span></div>
        <div className="actions"><button onClick={() => loadDemo('en')}>{t.sampleEn}</button>
          <button onClick={() => loadDemo('zh')}>{t.sampleZh}</button></div>
      </div>}
      <div className="workspace">
        <section className="panel editor">
          <div className="panel-head"><h2><label htmlFor="draft">{t.draft}</label></h2>
            <span className="language-badge" aria-label={before.language === 'en' ? 'English' : '中文'}>{before.language.toUpperCase()}</span></div>
          <p className="muted" id="draft-help">{t.draftHelp}</p>
          <textarea id="draft" aria-describedby="draft-help" lang={before.language} value={input} disabled={busy}
            placeholder={t.placeholder} onChange={(event) => editInput(event.target.value)} />
          <Highlights text={input} result={before} t={t} />
        </section>
        <aside className="panel diagnosis" aria-label={t.analysis}>
          <h2>{t.analysis}</h2><Score result={before} t={t} />
        </aside>
      </div>

      <section className="panel fact-panel">
        <h2><Icon name="lock" />{t.lockedFacts}</h2>
        <p className="muted">{t.lockHelp}</p>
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
              })}><span aria-hidden="true">{isLocked ? '✓' : '○'}</span>{fact.text}</button>
          }) : <span className="muted">{t.noneFacts}</span>}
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
      </div>
      <details className="panel history" onToggle={(event) => {
        if (event.currentTarget.open) updateHistory(listHistory)
      }}>
        <summary>{t.history}</summary>
        <p className="muted">{t.historyPrivacy}</p>
        {historyError && <p role="alert">{t.historyError}</p>}
        {history.length > 0 ? <>
          <ul>{history.map((entry) => {
            const label = entry.input.trim().replace(/\s+/gu, ' ').slice(0, 80)
            return <li key={entry.id}>
              <p>{label} · <time dateTime={new Date(entry.savedAt).toISOString()}>
                {new Date(entry.savedAt).toLocaleString(language)}
              </time></p>
              <div className="actions">
                <button disabled={busy} aria-label={t.historyOpen + ' · ' + label}
                  onClick={() => openHistory(entry)}>{t.historyOpen}</button>
                <button aria-label={t.historyDelete + ' · ' + label}
                  onClick={() => updateHistory(() => deleteHistory(entry.id))}>{t.historyDelete}</button>
              </div>
            </li>
          })}</ul>
          <button onClick={() => updateHistory(clearHistory)}>{t.historyClear}</button>
        </> : <p className="muted">{t.historyEmpty}</p>}
      </details>
      <p className="status" role="status">{status && t[status]}{status === 'providerError' && httpStatus ? ' (HTTP ' + httpStatus + ')' : ''}</p>

      {result && alignment && after && polishedCheck && <>
        <section className="panel review">
          <div className="panel-head"><h2>{t.review}</h2>
            <div className="actions"><button onClick={() => setRejected(new Set())}>{t.acceptAll}</button>
              <button onClick={() => setRejected(new Set(alignment.edits.flatMap((edit, index) => edit.changed ? [index] : [])))}>{t.rejectAll}</button></div>
          </div>
          <p className="muted">{t.reviewHelp}</p>
          {result.canned && <p className="sample-label">{t.canned}</p>}
          <Conservation title={t.polishedCheck} result={polishedCheck} t={t} />
          <div className="review-scores"><div><h3>{t.analysis}</h3><Score result={before} t={t} /></div>
            <div><h3>{t.polishedAnalysis}</h3><Score result={after} t={t} /></div></div>
          <ol className="edits" aria-label={t.changes}>
            {alignment.edits.map((edit, index) => <li key={index}>
              {!edit.changed ? <p>{edit.after?.text}</p> : <>
                <div className="diff-text">
                  {edit.before?.text === edit.after?.text && <small>{t.format}</small>}
                  {wordDiff(edit.before?.text ?? '', edit.after?.text ?? '').map((part, partIndex) =>
                    part.kind === 'added' ? <ins key={partIndex}>{part.text}</ins>
                      : part.kind === 'removed' ? <del key={partIndex}>{part.text}</del>
                        : <span key={partIndex}>{part.text}</span>)}
                </div>
                <div className="actions">
                  <button aria-pressed={!rejected.has(index)} aria-label={t.accept + ' ' + (index + 1)}
                    onClick={() => setRejected((current) => new Set([...current].filter((item) => item !== index)))}>{t.accept}</button>
                  <button aria-pressed={rejected.has(index)} aria-label={t.reject + ' ' + (index + 1)}
                    onClick={() => setRejected((current) => new Set([...current, index]))}>{t.reject}</button>
                </div>
              </>}
            </li>)}
          </ol>
        </section>
        <section className="panel final-panel">
          <h2>{t.final}</h2>
          <Conservation title={t.finalCheck} result={finalCheck} t={t} />
          <textarea aria-label={t.final} readOnly value={final} />
          <div className="actions export-actions">
            <button className="primary" onClick={async () => {
              try { await navigator.clipboard.writeText(final); setStatus('copied') }
              catch { setStatus('copyFailure') }
            }}>{t.copy}</button>
            <button onClick={() => download(final, 'prose-anchor.txt', 'text/plain')}>{t.downloadTxt}</button>
            <button onClick={() => download(final, 'prose-anchor.md', 'text/markdown')}>{t.downloadMd}</button>
            <button onClick={() => exportReport('md')}>{t.reportMd}</button>
            <button onClick={() => exportReport('html')}>{t.reportHtml}</button>
          </div>
          {(status === 'copied' || status === 'copyFailure') && <p className="muted">{t[status]}</p>}
        </section>
      </>}
    </main>
    <footer className="site-footer"><div className="shell">
      <strong>ProseAnchor</strong><p>{t.privacy}</p><p>{t.disclaimer} {t.affiliation}</p>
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
