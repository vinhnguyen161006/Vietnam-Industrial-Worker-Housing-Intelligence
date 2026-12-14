import { lazy } from 'react'
import { Navigate, Route, Routes, useParams } from 'react-router-dom'

import RequireAuth from './components/common/RequireAuth'
import AppLayout from './layouts/AppLayout'
import NotFoundPage from './pages/NotFoundPage'

const MapPage = lazy(() => import('./pages/MapPage'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'))
const ScoringPage = lazy(() => import('./pages/ScoringPage'))

function ProvinceRedirect() {
  const { provinceCode } = useParams()
  return <Navigate to={`/?province=${provinceCode ?? ''}`} replace />
}

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<MapPage />} />
        <Route path="analytics" element={<RequireAuth><AnalyticsPage /></RequireAuth>} />
        <Route path="scoring" element={<RequireAuth><ScoringPage /></RequireAuth>} />
        <Route path="map" element={<Navigate to="/" replace />} />
        <Route path="population" element={<Navigate to="/analytics" replace />} />
        <Route path="explorer" element={<Navigate to="/analytics" replace />} />
        <Route path="parks" element={<Navigate to="/analytics" replace />} />
        <Route path="housing" element={<Navigate to="/analytics" replace />} />
        <Route path="decision-support" element={<Navigate to="/scoring" replace />} />
        <Route path="provinces/:provinceCode" element={<ProvinceRedirect />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
