import { lazy } from 'react'
import { Route, Routes } from 'react-router-dom'

import AppLayout from './layouts/AppLayout'
import NotFoundPage from './pages/NotFoundPage'

const OverviewPage = lazy(() => import('./pages/OverviewPage'))
const MapPage = lazy(() => import('./pages/MapPage'))
const PopulationAnalyticsPage = lazy(() => import('./pages/PopulationAnalyticsPage'))
const DataExplorerPage = lazy(() => import('./pages/DataExplorerPage'))
const ProvinceDetailPage = lazy(() => import('./pages/ProvinceDetailPage'))
const DecisionSupportPage = lazy(() => import('./pages/DecisionSupportPage'))

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<OverviewPage />} />
        <Route path="map" element={<MapPage />} />
        <Route path="population" element={<PopulationAnalyticsPage />} />
        <Route path="explorer" element={<DataExplorerPage />} />
        <Route path="provinces/:provinceCode" element={<ProvinceDetailPage />} />
        <Route path="decision-support" element={<DecisionSupportPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
