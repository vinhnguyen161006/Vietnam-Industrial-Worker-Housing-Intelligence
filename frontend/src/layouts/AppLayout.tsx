import { NavLink, Outlet, useLocation } from 'react-router-dom'

import DataUpdateInfo from '../components/common/DataUpdateInfo'
import ProvinceSearch from '../components/common/ProvinceSearch'

const navItems = [
  { to: '/', label: 'Overview', title: 'Overview Dashboard' },
  { to: '/map', label: 'Interactive Map', title: 'Interactive Vietnam Map' },
  { to: '/population', label: 'Population Analytics', title: 'Population Analytics' },
  { to: '/explorer', label: 'Data Explorer', title: 'Data Explorer' },
  { to: '/decision-support', label: 'Decision Support', title: 'Decision Support' },
]

const provinceDetailItem = { to: '/provinces', label: 'Province Detail', title: 'Province Detail' }

export default function AppLayout() {
  const { pathname } = useLocation()
  const current =
    navItems.find((item) => item.to === pathname) ??
    (pathname.startsWith('/provinces/') ? provinceDetailItem : navItems[0])

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 flex-col bg-navy-900 text-slate-200 md:flex">
        <div className="px-6 py-5 text-lg font-semibold tracking-wide text-white">VIWHI</div>
        <nav className="flex flex-col gap-1 px-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `rounded-lg px-3 py-2 text-sm transition-colors ${
                  isActive ? 'bg-accent-600 text-white' : 'hover:bg-navy-800'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex flex-col">
            <h1 className="text-base font-semibold text-slate-900">{current.title}</h1>
            <DataUpdateInfo />
          </div>
          <ProvinceSearch />
        </header>
        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
