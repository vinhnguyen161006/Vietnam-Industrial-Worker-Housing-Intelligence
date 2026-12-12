import { Link } from 'react-router-dom'

import StatusPanel from '../components/common/StatusPanel'

export default function NotFoundPage() {
  return (
    <StatusPanel compact>
      This page does not exist.{' '}
      <Link to="/" className="font-medium text-accent-600 hover:underline">
        Back to overview
      </Link>
    </StatusPanel>
  )
}
