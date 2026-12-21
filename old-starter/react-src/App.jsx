import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Shell from './components/Shell.jsx'
import Home from './pages/Home.jsx'
import Placeholder from './pages/Placeholder.jsx'
// CLUE: NAV drives both the sidebar and the routes. Replace `Placeholder` with a real page as each phase lands.
const NAV = [
  { path: '/', label: 'Home', icon: 'home', page: Home },
  { path: '/explore', label: 'Explore', icon: 'compass' },
  { path: '/communities', label: 'Communities', icon: 'users' },
  { path: '/events', label: 'Events', icon: 'calendar' },
  { path: '/messages', label: 'Messages', icon: 'message' },
  { path: '/saved', label: 'Saved', icon: 'bookmark' },
  { path: '/profile', label: 'Profile', icon: 'user' },
  { path: '/settings', label: 'Settings', icon: 'settings' },
  { path: '/safety', label: 'Safety', icon: 'shield' },
]
const EXTRA = [['notifications', 'Notifications'], ['search', 'Search'], ['about', 'About Kindred'], ['terms', 'Terms of Service (draft)'], ['privacy', 'Privacy Policy (draft)'], ['guidelines', 'Community Guidelines']]
export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Shell nav={NAV} />}>
          {NAV.map(n => { const P = n.page; return <Route key={n.path} path={n.path} element={P ? <P /> : <Placeholder title={n.label} />} /> })}
          {EXTRA.map(([p, t]) => <Route key={p} path={'/' + p} element={<Placeholder title={t} />} />)}
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
