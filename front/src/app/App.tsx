import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router'
import type { ReactNode } from 'react'
import '../css/reset.css'
import '../css/theme.css'
import '../css/page.css'
import '../css/ui.css'
import '../css/forms.css'
import '../css/shell.css'
import Layout from '../components/Layout'
import { useAuth } from '../lib/auth'
import Login from '../pages/Login'
import Home from '../pages/Home'
import PageView from '../pages/page/PageView'
import Builder from '../pages/Builder'
import Users from '../pages/Users'
import Settings from '../pages/Settings'
import NotFound from '../pages/NotFound'
import { ConfirmHost } from '../shared/Confirm'

// logged out: any address goes to /login, which sends you back where you were going after signing in
function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return children
}

// pages people build in the browser live at /p/<slug> (any depth: the tree is data, not routes).
// a fixed screen: create it in pages/, add a <Route> here and a link in components/Sidebar.tsx + MobileNav.tsx
// the builder changes page structure: admins only (the server refuses the writes anyway)
function AdminOnly({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth()
  return isAdmin ? children : <Navigate to="/" replace />
}

export default function App() {
  return (
    <BrowserRouter>
      {/* the app's own confirm dialog (shared/Confirm.tsx): never the browser's confirm() */}
      <ConfirmHost />
      <Routes>
        <Route path="login" element={<Login />} />
        <Route
          element={
            <RequireAuth>
              <Layout />
            </RequireAuth>
          }
        >
          <Route index element={<Home />} />
          <Route path="p/:slug" element={<PageView />} />
          <Route path="builder" element={<AdminOnly><Builder /></AdminOnly>} />
          <Route path="users" element={<Users />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
