import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import '../css/reset.css'
import '../css/theme.css'
import '../css/page.css'
import '../css/ui.css'
import '../css/forms.css'
import Layout from '../components/Layout'
import Home from '../pages/Home'
import PageView from '../pages/page/PageView'
import Users from '../pages/Users'
import Settings from '../pages/Settings'
import NotFound from '../pages/NotFound'
import Login from '../pages/Login'
import { useSession } from '../hooks/LOCAL/useSession'

// pages people build in the browser live at /p/<slug> (any depth: the tree is data, not routes).
// a fixed screen: create it in pages, add a <Route> here and an item in shared/Menu.tsx
// logged out: every address shows the login page and stays in the bar, so you land where you were going
export default function App() {
  const { session } = useSession()

  return (
    <BrowserRouter>
      {session ? (
        <Routes>
          <Route path="login" element={<Navigate to="/" replace />} />
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="p/:slug" element={<PageView />} />
            <Route path="users" element={<Users />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      ) : (
        <Login />
      )}
    </BrowserRouter>
  )
}
