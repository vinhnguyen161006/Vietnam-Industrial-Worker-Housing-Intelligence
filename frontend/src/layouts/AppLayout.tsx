import { Suspense, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'

import DataUpdateInfo from '../components/common/DataUpdateInfo'
import ProvinceSearch from '../components/common/ProvinceSearch'
import StatusPanel from '../components/common/StatusPanel'

const navItems = [
  { to: '/', label: 'Overview', title: 'Overview Dashboard' },
  { to: '/map', label: 'Interactive Map', title: 'Interactive Vietnam Map' },
  { to: '/population', label: 'Population Analytics', title: 'Population Analytics' },
  { to: '/explorer', label: 'Data Explorer', title: 'Data Explorer' },
  { to: '/decision-support', label: 'Decision Support', title: 'Decision Support' },
]

const provinceDetailItem = { to: '/provinces', label: 'Province Detail', title: 'Province Detail' }
const notFoundItem = { to: '*', label: 'Not found', title: 'Page not found' }

export default function AppLayout() {
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const current =
    navItems.find((item) => item.to === pathname) ??
    (pathname.startsWith('/provinces/') ? provinceDetailItem : pathname === '/' ? navItems[0] : notFoundItem)

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-lg px-3 py-2 text-sm transition-colors ${isActive ? 'bg-accent-600 text-white' : 'hover:bg-navy-800'}`

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 flex-col bg-navy-900 text-ink-200 md:flex">
        <div className="px-6 pb-6 pt-6">
          <p className="text-lg font-semibold tracking-wide text-white">VIWHI</p>
          <p className="mt-1 text-xs leading-snug text-ink-300">Worker housing market screening</p>
        </div>
        <nav aria-label="Main" className="flex flex-col gap-1 px-3">
          {navItems.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.to === '/'} className={linkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <p className="mt-auto border-t border-navy-700 px-6 py-5 text-xs leading-relaxed text-ink-300">
          Population data only. Check each source and year before use.
        </p>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-ink-200 bg-white px-6 py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
              className="rounded-lg border border-ink-300 px-3 py-1.5 text-sm font-medium text-ink-700 md:hidden"
            >
              Menu
            </button>
            <div className="flex flex-col">
              <h1 className="text-base font-semibold text-ink-900">{current.title}</h1>
              <DataUpdateInfo />
            </div>
          </div>
          <ProvinceSearch />
        </header>
        {menuOpen && (
          <nav
            id="mobile-nav"
            aria-label="Main"
            className="flex flex-col gap-1 bg-navy-900 p-3 text-ink-200 md:hidden"
          >
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={linkClass}
                onClick={() => setMenuOpen(false)}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        )}
        <main className="flex-1 p-6">
          <Suspense fallback={<StatusPanel compact>Loading page...</StatusPanel>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
