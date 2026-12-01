import { BrowserRouter, Route, Routes } from 'react-router'
import '../css/reset.css'
import '../css/theme.css'
import '../css/page.css'
import '../css/ui.css'
import '../css/forms.css'
import Layout from '../components/Layout'
import Home from '../pages/Home'
import Users from '../pages/Users'
import Blog from '../pages/blog/Blog'
import BlogPost from '../pages/blog/BlogPost'
import Notes from '../pages/Notes'
import Gallery from '../pages/Gallery'
import Resume from '../pages/Resume'
import Settings from '../pages/Settings'
import NotFound from '../pages/NotFound'

// add a page: create it in pages, add a <Route> here and an item in Menu.tsx
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="blog" element={<Blog />} />
          <Route path="blog/:id" element={<BlogPost />} />
          <Route path="notes" element={<Notes />} />
          <Route path="users" element={<Users />} />
          <Route path="gallery" element={<Gallery />} />
          <Route path="resume" element={<Resume />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
