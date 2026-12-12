import type { ReactNode } from 'react'

import type { AsyncState } from '../../hooks/useAsync'
import StatusPanel from './StatusPanel'

interface AsyncBlockProps<T> {
  state: AsyncState<T>
  loadingText: string
  emptyText: string
  isEmpty?: (data: T) => boolean
  children: (data: T) => ReactNode
}

export default function AsyncBlock<T>({ state, loadingText, emptyText, isEmpty, children }: AsyncBlockProps<T>) {
  if (state.loading) {
    return <StatusPanel compact>{loadingText}</StatusPanel>
  }

  if (state.error) {
    return (
      <StatusPanel compact tone="error" action={{ label: 'Retry', onClick: state.reload }}>
        Could not load data: {state.error}
      </StatusPanel>
    )
  }

  if (state.data === null || (isEmpty && isEmpty(state.data))) {
    return <StatusPanel compact>{emptyText}</StatusPanel>
  }

  return <>{children(state.data)}</>
}
