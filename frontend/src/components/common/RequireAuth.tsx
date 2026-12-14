import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'

import { useAuth } from '../../hooks/useAuth'
import StatusPanel from './StatusPanel'

export default function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth()
  if (status === 'loading') return <StatusPanel compact>Đang tải...</StatusPanel>
  if (status === 'anonymous') return <Navigate to="/" replace />
  return children
}
