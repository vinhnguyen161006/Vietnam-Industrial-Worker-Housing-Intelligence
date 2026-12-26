import { Fragment, Suspense, useEffect, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'

import GlobalSearch from '../components/common/GlobalSearch'
import StatusPanel from '../components/common/StatusPanel'

interface NavItem {
  to: string
  label: string
  icon: ReactNode
  extension?: boolean
}

function Icon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  )
}

const NAV_ITEMS: NavItem[] = [
  { to: '/dashboard', label: 'Tổng quan', icon: <Icon path="M3 12l9-8 9 8M5 10v10h14V10" /> },
  { to: '/map', label: 'Bản đồ', icon: <Icon path="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14" /> },
  { to: '/analytics/population', label: 'Dân số', icon: <Icon path="M16 11a3 3 0 100-6 3 3 0 000 6zM8 12a3 3 0 100-6 3 3 0 000 6zM2 20c0-3 3-5 6-5s6 2 6 5M14 15c3 0 8 1 8 5" /> },
  { to: '/analytics/poi', label: 'Điểm quan tâm', icon: <Icon path="M12 21s7-6 7-11a7 7 0 10-14 0c0 5 7 11 7 11zM12 12a2 2 0 100-4 2 2 0 000 4z" /> },
  { to: '/analytics/business', label: 'Doanh nghiệp', icon: <Icon path="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6M9 10h.01M15 10h.01" /> },
  { to: '/compare', label: 'So sánh khu vực', icon: <Icon path="M7 4v16M17 4v16M3 8h8M13 16h8" /> },
  { to: '/spatial-analysis', label: 'Phân tích không gian', icon: <Icon path="M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8z" /> },
  { to: '/data-sources', label: 'Nguồn dữ liệu', icon: <Icon path="M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3" /> },
  { to: '/extension/housing', label: 'Nhà ở công nhân', extension: true, icon: <Icon path="M3 11l9-7 9 7M5 10v10h14V10M9 20v-6h6v6" /> },
  { to: '/extension/scoring', label: 'Chấm điểm vị trí', extension: true, icon: <Icon path="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" /> },
]

export default function AppLayout() {
  const { pathname } = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const fullBleed = pathname === '/map'

  useEffect(() => {
    setDrawerOpen(false)
  }, [pathname])

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
      isActive ? 'bg-white/15 text-white' : 'text-white/75 hover:bg-white/10 hover:text-white'
    } md:justify-center md:px-0`

  return (
    <div className="flex h-screen">
      {drawerOpen && <button type="button" aria-label="Đóng menu" onClick={() => setDrawerOpen(false)} className="fixed inset-0 z-[1400] bg-black/40 md:hidden" />}
      <aside
        id="sidebar"
        aria-label="Điều hướng chính"
        className={`fixed inset-y-0 left-0 z-[1500] flex w-[248px] flex-col bg-sidebar text-white transition-transform md:static md:w-16 md:translate-x-0 ${
          drawerOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 shrink-0 items-center gap-2 border-b border-white/10 px-4 md:justify-center md:px-0">
          <img src="/favicon.svg?v=2" alt="" className="h-8 w-8 shrink-0" />
          <p className="min-w-0 truncate text-sm font-semibold md:hidden">Dong Nai Market Intelligence</p>
        </div>
        <nav aria-label="Chính" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3">
          {NAV_ITEMS.map((item, index) => (
            <Fragment key={item.to}>
              {item.extension && !NAV_ITEMS[index - 1]?.extension && (
                <p className="mt-3 px-3 text-[11px] font-semibold uppercase tracking-wide text-white/50 md:hidden">Mở rộng</p>
              )}
              {item.extension && !NAV_ITEMS[index - 1]?.extension && <hr aria-hidden="true" className="my-1 hidden border-white/15 md:block" />}
              <NavLink to={item.to} className={linkClass} title={item.label} aria-label={item.label}>
                {item.icon}
                <span className="truncate md:hidden">{item.label}</span>
              </NavLink>
            </Fragment>
          ))}
        </nav>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="relative z-[1100] flex h-16 shrink-0 items-center gap-3 border-b border-ink-100 bg-white px-4">
          <button
            type="button"
            aria-label="Mở menu"
            aria-expanded={drawerOpen}
            aria-controls="sidebar"
            onClick={() => setDrawerOpen(true)}
            className="rounded-lg border border-ink-200 px-2.5 py-1.5 text-sm font-medium text-ink-700 md:hidden"
          >
            Menu
          </button>
          <GlobalSearch />
        </header>
        <main className={fullBleed ? 'relative min-h-0 flex-1' : 'min-h-0 flex-1 overflow-y-auto'}>
          <Suspense fallback={<StatusPanel compact>Đang tải...</StatusPanel>}>
            {fullBleed ? (
              <Outlet />
            ) : (
              <div className="mx-auto w-full max-w-7xl p-4 md:p-6">
                <Outlet />
              </div>
            )}
          </Suspense>
        </main>
      </div>
    </div>
  )
}
