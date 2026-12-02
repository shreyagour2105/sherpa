import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const buildTimeUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const buildTimeAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

function validValue(v: string | undefined): v is string {
  return Boolean(v && !v.startsWith('<'))
}

export const isSupabaseConfigured = validValue(buildTimeUrl) && validValue(buildTimeAnonKey)

function makeClient(url: string, anonKey: string): SupabaseClient {
  return createClient(url, anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
}

let activeClient: SupabaseClient | null =
  validValue(buildTimeUrl) && validValue(buildTimeAnonKey) ? makeClient(buildTimeUrl, buildTimeAnonKey) : null

export function getSupabaseClient(): SupabaseClient | null {
  return activeClient
}

export function initSupabaseClient(url: string, anonKey: string): SupabaseClient | null {
  if (activeClient) return activeClient
  if (!validValue(url) || !validValue(anonKey)) return null
  activeClient = makeClient(url.trim(), anonKey.trim())
  return activeClient
}

export const supabase: SupabaseClient | null = activeClient
