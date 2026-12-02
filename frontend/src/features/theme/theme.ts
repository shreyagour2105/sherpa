import { useCallback, useEffect, useState } from 'react'

/** Learner's theme choice. 'system' follows the operating system setting. */
export type ThemePreference = 'light' | 'dark' | 'system'

const KEY = 'sherpa.theme'

export function loadThemePreference(): ThemePreference {
  try {
    const v = window.localStorage.getItem(KEY)
    return v === 'light' || v === 'dark' || v === 'system' ? v : 'system'
  } catch {
    return 'system'
  }
}

function systemPrefersDark(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return false
  }
}

export function resolveTheme(pref: ThemePreference): 'light' | 'dark' {
  return pref === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : pref
}

export function applyTheme(pref: ThemePreference): void {
  const dark = resolveTheme(pref) === 'dark'
  document.documentElement.classList.toggle('dark', dark)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#131612' : '#F4F2EC')
}

/** Theme state shared by every toggle on the page, persisted across visits. */
export function useTheme() {
  const [pref, setPref] = useState<ThemePreference>(loadThemePreference)

  useEffect(() => {
    applyTheme(pref)
    if (pref !== 'system') return
    let mq: MediaQueryList | null = null
    try {
      mq = window.matchMedia('(prefers-color-scheme: dark)')
    } catch {
      return
    }
    const onChange = () => applyTheme('system')
    mq.addEventListener?.('change', onChange)
    return () => mq?.removeEventListener?.('change', onChange)
  }, [pref])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) setPref(loadThemePreference())
    }
    const onLocal = () => setPref(loadThemePreference())
    window.addEventListener('storage', onStorage)
    window.addEventListener('sherpa:theme', onLocal)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('sherpa:theme', onLocal)
    }
  }, [])

  const choose = useCallback((next: ThemePreference) => {
    try {
      window.localStorage.setItem(KEY, next)
    } catch {
      // Storage may be unavailable (private mode); the theme still applies for this page.
    }
    setPref(next)
    window.dispatchEvent(new Event('sherpa:theme'))
  }, [])

  return { preference: pref, resolved: resolveTheme(pref), choose }
}
