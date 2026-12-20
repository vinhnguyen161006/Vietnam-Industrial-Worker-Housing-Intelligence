import { lazy } from 'react'
import { Route, Routes } from 'react-router-dom'

import RequireAuth from './components/common/RequireAuth'
import AppLayout from './layouts/AppLayout'
import NotFoundPage from './pages/NotFoundPage'

const MapPage = lazy(() => import('./pages/MapPage'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'))
const ScoringPage = lazy(() => import('./pages/ScoringPage'))

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<MapPage />} />
        <Route path="analytics" element={<RequireAuth><AnalyticsPage /></RequireAuth>} />
        <Route path="scoring" element={<RequireAuth><ScoringPage /></RequireAuth>} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
