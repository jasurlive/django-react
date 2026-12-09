import { Outlet, useLocation } from 'react-router'
import Sidebar from './Sidebar'
import MobileNav from './MobileNav'
import ErrorBoundary from './ErrorBoundary'
import { useSessionSync } from '../hooks/GET/useSessionSync'

// every signed-in route renders inside this: sidebar (desktop) or bottom bar (phones) + page area
export default function Layout() {
  const { pathname } = useLocation()
  useSessionSync()

  return (
    <div className="shell">
      <Sidebar />
      <MobileNav />

      <main className="shell-main">
        {/* key resets the error when you navigate to another page */}
        <ErrorBoundary key={pathname}>
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  )
}
