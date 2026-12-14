import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'

import GoogleSignIn from '../components/common/GoogleSignIn'
import StatusPanel from '../components/common/StatusPanel'
import { useAuth } from '../hooks/useAuth'
import { fetchDataSources } from '../services/provinceService'

const allNavItems = [
  { to: '/', label: 'Bản đồ' },
  { to: '/analytics', label: 'Phân tích' },
  { to: '/scoring', label: 'Chấm điểm' },
]

export default function AppLayout() {
  const { pathname } = useLocation()
  const { status, user, signOut } = useAuth()
  const signedIn = status === 'signed-in'
  const navItems = signedIn ? allNavItems : allNavItems.slice(0, 1)
  const [menuOpen, setMenuOpen] = useState(false)
  const fullBleed = pathname === '/'
  const [hasMockData, setHasMockData] = useState(false)

  useEffect(() => {
    fetchDataSources()
      .then((sources) => setHasMockData(sources.some((source) => source.data_status === 'mock')))
      .catch(() => setHasMockData(false))
  }, [])

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
      isActive ? 'bg-white/20 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white'
    }`

  return (
    <div className="flex h-screen flex-col">
      <header className="relative z-[1100] flex h-14 shrink-0 items-center gap-6 bg-brand-600 px-4 text-white shadow-md">
        <NavLink to="/" className="flex items-baseline gap-2">
          <span className="text-lg font-semibold tracking-wide">VIWHI</span>
          <span className="hidden text-xs text-white/75 sm:inline">Nhà ở công nhân</span>
        </NavLink>
        {signedIn && (
          <nav aria-label="Chính" className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.to === '/'} className={linkClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="ml-auto flex items-center gap-3">
          {hasMockData && (
            <span
              title="Đang dùng dữ liệu mẫu tổng hợp, không phải dữ liệu thật"
              className="rounded bg-amber-300 px-2 py-0.5 text-xs font-semibold text-amber-950"
            >
              MOCK DATA · Dữ liệu mẫu
            </span>
          )}
          {status === 'anonymous' && <GoogleSignIn />}
          {signedIn && user && (
            <div className="flex items-center gap-2">
              {user.picture && (
                <img src={user.picture} alt="" referrerPolicy="no-referrer" className="h-7 w-7 rounded-full" />
              )}
              <span className="hidden max-w-40 truncate text-sm md:inline">{user.name ?? user.email}</span>
              <button
                type="button"
                onClick={signOut}
                className="rounded-md border border-white/40 px-3 py-1 text-sm font-medium hover:bg-white/10"
              >
                Đăng xuất
              </button>
            </div>
          )}
          {signedIn && (
            <button
              type="button"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
              className="rounded-md border border-white/40 px-3 py-1 text-sm font-medium md:hidden"
            >
              Menu
            </button>
          )}
        </div>
        {signedIn && menuOpen && (
          <nav
            id="mobile-nav"
            aria-label="Chính"
            className="absolute inset-x-0 top-14 flex flex-col gap-1 bg-brand-700 p-3 shadow-lg md:hidden"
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
  )
}
