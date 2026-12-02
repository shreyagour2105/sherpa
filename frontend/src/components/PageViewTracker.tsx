import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { recordPageView } from '../services/api'

const PREVIEW = import.meta.env.VITE_PREVIEW === '1'

/**
 * Sends one anonymous page-view event per real navigation. Dashboard routes are
 * skipped so the observability UI never counts itself as learner traffic.
 */
export function PageViewTracker() {
  const { pathname } = useLocation()
  const last = useRef<{ path: string; at: number } | null>(null)

  useEffect(() => {
    if (PREVIEW || pathname.startsWith('/admin')) return
    const now = Date.now()
    if (last.current && last.current.path === pathname && now - last.current.at < 2_000) return
    last.current = { path: pathname, at: now }
    recordPageView(pathname)
  }, [pathname])

  return null
}
