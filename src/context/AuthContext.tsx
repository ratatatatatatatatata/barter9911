import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from 'react'
import { configured, supa } from '../data/config'
import { getUserProfile } from '../data/market'
import type { AppUser } from '../types'
type Account = { uid: string; displayName: string; email: string }
type State = {
  account: Account | null
  profile: AppUser | null
  loading: boolean
  configured: boolean
  isAdmin: boolean
  refreshProfile: () => Promise<void>
}
const Context = createContext<State | null>(null)
export function AuthProvider({ children }: { children: ReactNode }) {
  const [account, set] = useState<Account | null>(null),
    [profile, save] = useState<AppUser | null>(null),
    [loading, busy] = useState(configured)
  const seq = useRef(0)
  const load = useCallback(async (uid: string) => {
    const n = ++seq.current
    try {
      const p = await getUserProfile(uid)
      if (n === seq.current) save(p)
    } catch {
      if (n === seq.current) save(null)
    } finally {
      if (n === seq.current) busy(false)
    }
  }, [])
  useEffect(() => {
    if (!supa) return
    let timer: number | undefined
    const { data } = supa.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED') return
      clearTimeout(timer)
      seq.current++
      const u = session?.user
      save(null)
      busy(!!u)
      set(
        u
          ? {
              uid: u.id,
              displayName: u.user_metadata.name || 'Member',
              email: u.email || '',
            }
          : null,
      )
      if (u) timer = window.setTimeout(() => void load(u.id), 0)
    })
    return () => {
      seq.current++
      clearTimeout(timer)
      data.subscription.unsubscribe()
    }
  }, [load])
  return (
    <Context.Provider
      value={{
        account,
        profile,
        loading,
        configured,
        isAdmin: profile?.role === 'admin',
        refreshProfile: async () => {
          if (account) await load(account.uid)
        },
      }}
    >
      {children}
    </Context.Provider>
  )
}
export function useAuth() {
  const c = useContext(Context)
  if (!c) throw Error('AuthProvider')
  return c
}
