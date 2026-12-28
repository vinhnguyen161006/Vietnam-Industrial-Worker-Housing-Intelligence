import { lazy } from 'react'
import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom'

import AppLayout from './layouts/AppLayout'
import NotFoundPage from './pages/NotFoundPage'
import { legacyToolLink } from './utils/sites'

const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const MapPage = lazy(() => import('./pages/MapPage'))
const PopulationPage = lazy(() => import('./pages/PopulationPage'))
const PoiPage = lazy(() => import('./pages/PoiPage'))
const BusinessPage = lazy(() => import('./pages/BusinessPage'))
const ComparePage = lazy(() => import('./pages/ComparePage'))
const DataSourcesPage = lazy(() => import('./pages/DataSourcesPage'))
const ReportPage = lazy(() => import('./pages/ReportPage'))
const HousingPage = lazy(() => import('./pages/HousingPage'))
const ScoringPage = lazy(() => import('./pages/ScoringPage'))

function SpatialRedirect() {
  const [params] = useSearchParams()
  return <Navigate to={legacyToolLink(params)} replace />
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="map" element={<MapPage />} />
        <Route path="analytics/population" element={<PopulationPage />} />
        <Route path="analytics/poi" element={<PoiPage />} />
        <Route path="analytics/business" element={<BusinessPage />} />
        <Route path="compare" element={<ComparePage />} />
        <Route path="spatial-analysis" element={<SpatialRedirect />} />
        <Route path="extension/housing" element={<HousingPage />} />
        <Route path="extension/scoring" element={<ScoringPage />} />
        <Route path="report" element={<ReportPage />} />
        <Route path="data-sources" element={<DataSourcesPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
