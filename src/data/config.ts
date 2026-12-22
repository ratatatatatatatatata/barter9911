import { createClient } from '@supabase/supabase-js'
const url = import.meta.env.VITE_SUPABASE_URL,
  key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const configured = Boolean(url && key)
export const supa = configured
  ? createClient(url, key, { auth: { flowType: 'pkce' } })
  : null
