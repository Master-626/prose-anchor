export type Provider = 'compatible' | 'gemini' | 'anthropic'
export type Mode = 'keep' | 'concise' | 'formal'
export type Settings = { provider: Provider; base: string; model: string; key: string; remember: boolean }
export const presets = {
  openai: { provider: 'compatible', base: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
  deepseek: { provider: 'compatible', base: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  openrouter: { provider: 'compatible', base: 'https://openrouter.ai/api/v1', model: '' },
  gemini: { provider: 'gemini', base: '', model: 'gemini-2.5-flash' },
  anthropic: { provider: 'anthropic', base: '', model: '' },
} as const

const configName = 'prose-anchor.settings'
export const keyName = 'prose-anchor.key'
export const defaults: Settings = { ...presets.openai, key: '', remember: false }

export function loadSettings(): Settings {
  try {
    const config = JSON.parse(localStorage.getItem(configName) ?? '{}') as Partial<Settings>
    const stored = sessionStorage.getItem(keyName) ?? localStorage.getItem(keyName)
    if (stored) return { ...defaults, ...config, ...JSON.parse(stored) }
    return { ...defaults, ...config, key: '', remember: false }
  } catch {
    return { ...defaults }
  }
}

export function sameCredential(a: Settings, b: Settings) {
  return a.key === b.key && a.remember === b.remember && a.provider === b.provider &&
    a.base === b.base && a.model === b.model
}

export function forgetKey() {
  try {
    sessionStorage.removeItem(keyName)
  } finally {
    localStorage.removeItem(keyName)
  }
}

export function saveSettings(settings: Settings) {
  const { key, remember, ...config } = settings
  localStorage.setItem(configName, JSON.stringify(config))
  forgetKey()
  if (key) (remember ? localStorage : sessionStorage).setItem(keyName, JSON.stringify(settings))
}
