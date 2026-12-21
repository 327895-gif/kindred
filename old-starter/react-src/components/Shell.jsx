import { NavLink, Outlet, Link } from 'react-router-dom'
import Icon from './Icon.jsx'
// CLUE: Shell = fixed top bar + left nav + content outlet. Layout reference is YouTube's hierarchy, not its look.
export default function Shell({ nav }) {
  return (
    <div className="app">
      <header className="topbar">
        <Link to="/" className="brand">Kindred</Link>
        {/* TODO(phase 2): wire search to /search results across people, posts, communities, events */}
        <div className="search"><Icon name="search" size={18} /><input placeholder="Search" /></div>
        <Link to="/notifications" className="iconbtn" aria-label="Notifications"><Icon name="bell" /></Link>
      </header>
      <nav className="side">
        {nav.map(n => (
          <NavLink key={n.path} to={n.path} end={n.path === '/'} className="navlink">
            <Icon name={n.icon} /><span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
      <main className="content"><Outlet /></main>
    </div>
  )
}
