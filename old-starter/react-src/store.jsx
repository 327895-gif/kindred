import { createContext, useContext, useEffect, useState } from 'react'
// CLUE: global local state. Accent color drives the --accent CSS variable app-wide.
const Ctx = createContext(null)
export function AppProvider({ children }) {
  const [accent, setAccent] = useState(() => localStorage.getItem('kindred.accent') || '#b8a0f2')
  const [requested, setRequested] = useState(() => JSON.parse(localStorage.getItem('kindred.requested') || '[]'))
  useEffect(() => {
    document.documentElement.style.setProperty('--accent', accent)
    localStorage.setItem('kindred.accent', accent)
  }, [accent])
  useEffect(() => { localStorage.setItem('kindred.requested', JSON.stringify(requested)) }, [requested])
  const requestMeet = id => setRequested(r => (r.includes(id) ? r : [...r, id]))
  return <Ctx.Provider value={{ accent, setAccent, requested, requestMeet }}>{children}</Ctx.Provider>
}
export const useApp = () => useContext(Ctx)
