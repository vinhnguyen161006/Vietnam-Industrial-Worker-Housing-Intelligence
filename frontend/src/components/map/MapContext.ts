import { createContext, useContext } from 'react'

import type { WemapMap } from './wemap'

export const MapContext = createContext<WemapMap | null>(null)
export const StyleVersionContext = createContext(0)

export function useMapInstance(): WemapMap {
  const map = useContext(MapContext)
  if (!map) throw new Error('useMapInstance must be used inside ProvinceMap')
  return map
}

export function useStyleVersion(): number {
  return useContext(StyleVersionContext)
}
