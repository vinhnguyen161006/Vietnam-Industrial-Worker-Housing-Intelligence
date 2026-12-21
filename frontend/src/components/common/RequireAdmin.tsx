import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'

import { useAuth } from '../../hooks/useAuth'
import StatusPanel from './StatusPanel'

export default function RequireAdmin({ children }: { children: ReactNode }) {
  const { status, user } = useAuth()
  if (status === 'loading') return <StatusPanel compact>Đang tải...</StatusPanel>
  if (status === 'anonymous' || !user?.is_admin) return <Navigate to="/dashboard" replace />
  return children
}
