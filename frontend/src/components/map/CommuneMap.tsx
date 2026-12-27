import type { ComponentProps, ReactNode } from 'react'

import CommuneLayer from './CommuneLayer'
import ProvinceMap from './ProvinceMap'

interface CommuneMapProps extends ComponentProps<typeof CommuneLayer> {
  compact: boolean
  children?: ReactNode
}

export default function CommuneMap({ compact, children, ...layer }: CommuneMapProps) {
  return (
    <ProvinceMap compact={compact}>
      <CommuneLayer {...layer} />
      {children}
    </ProvinceMap>
  )
}
