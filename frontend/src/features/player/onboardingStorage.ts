const ONBOARDING_STORAGE_KEY = 'sherpa.onboarding.v1.completed'

export function isOnboardingCompleted(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage?.getItem(ONBOARDING_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function setOnboardingCompleted(completed: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (completed) window.localStorage.setItem(ONBOARDING_STORAGE_KEY, 'true')
      else window.localStorage.removeItem(ONBOARDING_STORAGE_KEY)
    }
  } catch {
    // Ignore storage errors
  }
}
