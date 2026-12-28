import type { ComponentProps, ReactNode } from 'react'

import CommuneLayer from './CommuneLayer'
import ProvinceMap from './ProvinceMap'

interface CommuneMapProps extends ComponentProps<typeof CommuneLayer> {
  compact: boolean
  printable?: boolean
  children?: ReactNode
}

export default function CommuneMap({ compact, printable, children, ...layer }: CommuneMapProps) {
  return (
    <ProvinceMap compact={compact} printable={printable}>
      <CommuneLayer {...layer} />
      {children}
    </ProvinceMap>
  )
}
