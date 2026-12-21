import { api } from './api'

export interface AuthUser {
  email: string
  name: string | null
  picture: string | null
  is_admin: boolean
}

export interface AuthSession {
  access_token: string
  token_type: string
  user: AuthUser
}

export async function loginWithGoogle(credential: string): Promise<AuthSession> {
  const response = await api.post<AuthSession>('/auth/google', { credential })
  return response.data
}

export async function fetchCurrentUser(): Promise<AuthUser> {
  const response = await api.get<AuthUser>('/auth/me')
  return response.data
}
