import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'

import AppLayout from './layouts/AppLayout'
import NotFoundPage from './pages/NotFoundPage'

const MapPage = lazy(() => import('./pages/MapPage'))

const HIDDEN_ROUTES = ['map', 'analytics', 'scoring', 'population', 'explorer', 'parks', 'housing', 'decision-support', 'provinces/:provinceCode']

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<MapPage />} />
        {HIDDEN_ROUTES.map((path) => (
          <Route key={path} path={path} element={<Navigate to="/" replace />} />
        ))}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
