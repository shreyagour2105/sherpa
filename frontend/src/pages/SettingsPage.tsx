import { useState } from 'react'
import { AppShell } from '../components/AppShell'
import { ConfirmDialog } from '../features/workspace/ConfirmDialog'
import { useTheme, type ThemePreference } from '../features/theme/theme'

const VOICE_KEY = 'sherpa.voice'
const PREFS: { id: ThemePreference; label: string }[] = [{ id: 'light', label: 'Light' }, { id: 'dark', label: 'Dark' }, { id: 'system', label: 'Match my device' }]

function readVoice(): boolean {
  try { return window.localStorage.getItem(VOICE_KEY) !== 'off' } catch { return true }
}

export function SettingsPage() {
  const { preference, choose } = useTheme()
  const [voice, setVoice] = useState(readVoice)
  const [confirm, setConfirm] = useState(false)
  const [resetDone, setResetDone] = useState(false)

  const toggleVoice = (on: boolean) => {
    setVoice(on)
    try { window.localStorage.setItem(VOICE_KEY, on ? 'on' : 'off') } catch { /* best effort */ }
  }
  const reset = () => {
    try {
      const keys: string[] = []
      for (let i = 0; i < window.localStorage.length; i++) { const k = window.localStorage.key(i); if (k && (k.startsWith('sherpa.progress.') || k === 'sherpa.activity.v1')) keys.push(k) }
      keys.forEach((k) => window.localStorage.removeItem(k))
    } catch { /* storage unavailable */ }
    setConfirm(false)
    setResetDone(true)
    window.setTimeout(() => window.location.reload(), 600)
  }

  return (
    <AppShell title="Settings">
      <h1 className="font-serif text-4xl tracking-tight">Settings</h1>
      <p className="mt-2 text-[var(--ink)]/75">These are stored in this browser. There is no account yet.</p>
      <section className="mt-8" aria-labelledby="set-theme">
        <h2 id="set-theme" className="text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">Appearance</h2>
        <div role="radiogroup" aria-label="Theme" className="mt-3 flex flex-wrap gap-2">
          {PREFS.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={preference === p.id} onClick={() => choose(p.id)}
              className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-sm ${preference === p.id ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]' : 'border-[var(--ink)]/20 bg-[var(--surface)] hover:border-[var(--ink)]/50'}`}>{p.label}</button>
          ))}
        </div>
      </section>
      <section className="mt-8" aria-labelledby="set-voice">
        <h2 id="set-voice" className="text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">Ecto</h2>
        <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={voice} onChange={(e) => toggleVoice(e.target.checked)} /> Speak Ecto’s answers and lesson captions aloud</label>
      </section>
      <section className="mt-8" aria-labelledby="set-reset">
        <h2 id="set-reset" className="text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">Progress</h2>
        <p className="mt-2 text-sm text-[var(--ink)]/75">Clears lessons, XP, streaks and badges saved in this browser. It cannot be undone.</p>
        <button type="button" onClick={() => setConfirm(true)} className="mt-3 cursor-pointer rounded-md border border-[var(--ink)]/25 px-3.5 py-2 text-sm font-medium hover:bg-[var(--surface-2)]">Reset my progress</button>
        {resetDone && <p role="status" className="mt-2 text-sm">Progress cleared.</p>}
      </section>
      <ConfirmDialog open={confirm} title="Reset all progress?" body="Your lessons, XP, streak and badges in this browser will be deleted." confirmLabel="Reset progress" onConfirm={reset} onCancel={() => setConfirm(false)} />
    </AppShell>
  )
}
