import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

import { ApiError, TOKEN_KEY } from '../services/api'
import { fetchCurrentUser, loginWithGoogle, type AuthUser } from '../services/authService'

type AuthStatus = 'loading' | 'anonymous' | 'signed-in'

interface AuthState {
  status: AuthStatus
  user: AuthUser | null
  signIn: (credential: string) => Promise<void>
  signOut: () => void
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(() => (localStorage.getItem(TOKEN_KEY) ? 'loading' : 'anonymous'))
  const [user, setUser] = useState<AuthUser | null>(null)

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return
    let active = true
    fetchCurrentUser()
      .then((current) => {
        if (!active) return
        setUser(current)
        setStatus('signed-in')
      })
      .catch((error: unknown) => {
        if (!active) return
        if (error instanceof ApiError && error.status !== null && error.status < 500) localStorage.removeItem(TOKEN_KEY)
        setStatus('anonymous')
      })
    return () => {
      active = false
    }
  }, [])

  const signIn = useCallback(async (credential: string) => {
    const session = await loginWithGoogle(credential)
    localStorage.setItem(TOKEN_KEY, session.access_token)
    setUser(session.user)
    setStatus('signed-in')
  }, [])

  const signOut = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    setUser(null)
    setStatus('anonymous')
  }, [])

  const value = useMemo(() => ({ status, user, signIn, signOut }), [status, user, signIn, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
