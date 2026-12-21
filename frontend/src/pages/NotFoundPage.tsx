import { Link } from 'react-router-dom'

import StatusPanel from '../components/common/StatusPanel'

export default function NotFoundPage() {
  return (
    <StatusPanel compact>
      Trang này không tồn tại.{' '}
      <Link to="/dashboard" className="font-medium text-brand-600 hover:underline">
        Về tổng quan
      </Link>
    </StatusPanel>
  )
}
