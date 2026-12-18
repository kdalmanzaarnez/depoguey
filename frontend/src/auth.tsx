import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api } from './api'

export type Role = 'employee' | 'admin'

export type User = {
  id: number
  username: string
  first_name: string
  last_name: string
  role: Role | null
}

type Auth = {
  user: User | null
  loading: boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
  /** Haalt de eigen gegevens opnieuw op, bijvoorbeeld na een rolwijziging. */
  refresh: () => Promise<void>
}

const AuthContext = createContext<Auth | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Niet ingelogd geeft 403; dan blijft user leeg.
    api('/auth/csrf/')
      .then(() => api<User>('/auth/me/'))
      .then(setUser, () => setUser(null))
      .finally(() => setLoading(false))
  }, [])

  async function login(username: string, password: string) {
    setUser(await api<User>('/auth/login/', { method: 'POST', body: { username, password } }))
    // Django geeft bij inloggen een nieuwe CSRF-token uit.
    await api('/auth/csrf/')
  }

  async function logout() {
    await api('/auth/logout/', { method: 'POST' })
    setUser(null)
  }

  async function refresh() {
    await api<User>('/auth/me/').then(setUser, () => setUser(null))
  }

  return <AuthContext value={{ user, loading, login, logout, refresh }}>{children}</AuthContext>
}

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('useAuth werkt alleen binnen AuthProvider')
  return auth
}
