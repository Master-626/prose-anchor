import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { customFact } from './facts'
import { buildPrompt, buildRequest, cleanOutput, polish } from './providers'
import { defaults, forgetKey, loadSettings, saveSettings } from './settings'

const key = 'test-private-key'
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const draft = 'It reached 10%.'
const locked = [customFact('10%')]

describe('providers', () => {
  it.each(['https://chosen.example', 'https://chosen.example/', 'https://chosen.example/chat/completions/'])(
    'builds a single chat completions path from %s', (base) => {
      const request = buildRequest({ ...defaults, base, key }, buildPrompt(draft, locked, 'keep'))
      expect(request.url).toBe('https://chosen.example/chat/completions')
    },
  )

  it('sends compatible chat completions to the chosen endpoint using only Authorization', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({ choices: [{ message: { content: 'Revised text: It reached 10%.' } }] }))
    const result = await polish({ ...defaults, base: 'https://chosen.example/v1/', model: 'choice', key }, draft, locked, 'keep', { fetcher })
    expect(result).toBe(draft)
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('https://chosen.example/v1/chat/completions')
    expect(init).toMatchObject({ redirect: 'error', credentials: 'omit', method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' } })
    const body = JSON.parse(String(init?.body))
    expect(body.model).toBe('choice')
    expect(body.messages).toMatchObject([{ role: 'system' }, { role: 'user' }])
    expect(JSON.parse(body.messages[1].content)).toEqual({ draft, lockedFacts: ['10%'] })
    expect(String(init?.body)).not.toContain(key)
  })

  it('sends Gemini content and the key only in its API key header', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({ candidates: [{
      content: { parts: [{ text: 'private reasoning', thought: true }, { text: draft }] },
    }] }))
    expect(await polish({ ...defaults, provider: 'gemini', model: 'models/sample', key }, draft, locked, 'concise', { fetcher })).toBe(draft)
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/sample:generateContent')
    expect(init?.headers).toEqual({ 'Content-Type': 'application/json', 'x-goog-api-key': key })
    const body = JSON.parse(String(init?.body))
    expect(body.systemInstruction.parts[0].text).toContain('fewer words')
    expect(body.contents).toEqual([{ role: 'user', parts: [{ text: expect.any(String) }] }])
    expect(JSON.parse(body.contents[0].parts[0].text)).toEqual({ draft, lockedFacts: ['10%'] })
    expect(String(init?.body)).not.toContain(key)
  })

  it('sends Anthropic Messages with its direct browser access header', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({ content: [{ type: 'text', text: draft }] }))
    expect(await polish({ ...defaults, provider: 'anthropic', model: 'sample', key }, draft, locked, 'formal', { fetcher })).toBe(draft)
    expect(fetcher).toHaveBeenCalledTimes(1)
    const [url, init] = fetcher.mock.calls[0]
    expect(url).toBe('https://api.anthropic.com/v1/messages')
    expect(init?.headers).toEqual({
      'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    })
    const body = JSON.parse(String(init?.body))
    expect(body).toMatchObject({ model: 'sample', max_tokens: expect.any(Number), messages: [{ role: 'user' }] })
    expect(body.system).toContain('formal publication')
    expect(String(init?.body)).not.toContain(key)
  })

  it.each([[401, 'auth'], [429, 'rate'], [200, 'empty'], [500, 'provider']])('classifies HTTP %s as %s', async (status, code) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({}, status))
    await expect(polish({ ...defaults, key }, draft, locked, 'keep', { fetcher })).rejects.toMatchObject({ code })
  })

  it('distinguishes cancellation, timeouts, and network errors', async () => {
    const settings = { ...defaults, key }
    const fetcher = vi.fn<typeof fetch>().mockImplementation(async (_url, options) => new Promise((_resolve, reject) => {
      options?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })
    }))
    await expect(polish(settings, draft, locked, 'keep', { fetcher, timeoutMs: 5 })).rejects.toMatchObject({ code: 'timeout' })
    const controller = new AbortController()
    const pending = polish(settings, draft, locked, 'keep', { fetcher, signal: controller.signal })
    controller.abort()
    await expect(pending).rejects.toMatchObject({ code: 'abort' })
    fetcher.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await expect(polish(settings, draft, locked, 'keep', { fetcher })).rejects.toMatchObject({ code: 'network' })
  })

  it('cleans nested fences and preambles and rejects credential-bearing URLs', () => {
    expect(cleanOutput('Here is the revised draft:\n```text\n' + draft + '\n```')).toBe(draft)
    expect(cleanOutput('以下是润色后的文本：\n内容。')).toBe('内容。')
    expect(() => buildRequest({ ...defaults, key, base: 'https://user:password@example.org/v1' }, buildPrompt(draft, locked, 'keep'))).toThrow('endpoint')
  })
})

describe('key storage', () => {
  function clear() { localStorage.clear(); sessionStorage.clear() }
  beforeEach(clear)
  afterEach(clear)

  it('defaults to session storage and keeps the key out of local configuration', () => {
    saveSettings({ ...defaults, key })
    expect(loadSettings()).toMatchObject({ key, remember: false })
    expect(Object.values(localStorage).join('')).not.toContain(key)
    expect(Object.values(sessionStorage).join('')).toContain(key)
  })

  it('moves the key to local storage when remembered and clears both on forget', () => {
    saveSettings({ ...defaults, key })
    saveSettings({ ...defaults, key, remember: true })
    expect(sessionStorage.length).toBe(0)
    expect(loadSettings()).toMatchObject({ key, remember: true })
    forgetKey()
    expect(loadSettings()).toMatchObject({ key: '', remember: false, model: defaults.model })
    expect(Object.values(localStorage).join('')).not.toContain(key)
  })
})

it.each([
  ['compatible', { choices: [{ finish_reason: 'length', message: { content: 'First.' } }] }],
  ['gemini', { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'First.' }] } }] }],
  ['anthropic', { stop_reason: 'max_tokens', content: [{ type: 'text', text: 'First.' }] }],
  ['anthropic', { stop_reason: 'model_context_window_exceeded', content: [{ type: 'text', text: 'First.' }] }],
] as const)('rejects truncated %s output even when text is present', async (provider, body) => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response(body))
  await expect(polish({ ...defaults, provider, key }, 'First. Second.', [], 'keep', { fetcher }))
    .rejects.toMatchObject({ code: 'truncated' })
})
