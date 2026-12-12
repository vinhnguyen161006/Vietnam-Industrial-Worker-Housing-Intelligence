import { Route, Routes } from 'react-router-dom'

import AppLayout from './layouts/AppLayout'
import DataExplorerPage from './pages/DataExplorerPage'
import DecisionSupportPage from './pages/DecisionSupportPage'
import MapPage from './pages/MapPage'
import OverviewPage from './pages/OverviewPage'
import PopulationAnalyticsPage from './pages/PopulationAnalyticsPage'
import ProvinceDetailPage from './pages/ProvinceDetailPage'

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
      </Route>
    </Routes>
  )
}
