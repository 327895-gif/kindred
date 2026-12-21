import { useState } from 'react'
import { PEOPLE, ROOMS, INTERESTS } from '../data/seed.js'
import { useApp } from '../store.jsx'
// CLUE: Home = people discovery. Default is ONE-TO-ONE (2 people max). Group rooms only appear after the user picks a group mode.
// Never show viewer counts. Rooms show participants/capacity (capacity set by host).
const MODES = [['one', 'One-to-one'], ['small', 'Small groups'], ['large', 'Large groups']]
const tile = hue => ({ background: `linear-gradient(135deg, hsl(${hue} 45% 32%), hsl(${(hue + 40) % 360} 40% 18%))` })

export default function Home() {
  const [mode, setMode] = useState('one')
  const [tag, setTag] = useState(null)
  const { requested, requestMeet } = useApp()
  const match = t => !tag || t.includes(tag)
  const rooms = ROOMS.filter(r => match(r.tags) && (mode === 'small' ? r.capacity <= 8 : r.capacity > 8))

  return (
    <div>
      <div className="filters">
        {MODES.map(([k, l]) => (
          <button key={k} className={mode === k ? 'chip on' : 'chip'} onClick={() => setMode(k)}>{l}</button>
        ))}
        <span className="divider" />
        <button className={!tag ? 'chip on' : 'chip'} onClick={() => setTag(null)}>All</button>
        {INTERESTS.map(i => (
          <button key={i} className={tag === i ? 'chip on' : 'chip'} onClick={() => setTag(i)}>{i}</button>
        ))}
      </div>

      {mode === 'one' ? (
        <div className="grid">
          {PEOPLE.filter(p => match(p.tags)).map(p => (
            <article key={p.id} className="card">
              <div className="thumb" style={tile(p.hue)}><span className="initial">{p.name[0]}</span></div>
              <div className="meta">
                <div><strong>{p.name}</strong><div className="muted">{p.tags.join(' · ')}</div></div>
                <button className="btn" disabled={requested.includes(p.id)} onClick={() => requestMeet(p.id)}>
                  {requested.includes(p.id) ? 'Requested' : 'Meet'}
                </button>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="grid">
          {rooms.map(r => (
            <article key={r.id} className="card">
              <div className="thumb" style={tile(r.hue)} />
              <div className="meta">
                <div><strong>{r.title}</strong><div className="muted">Hosted by {r.host} · {r.participants}/{r.capacity}</div></div>
                {/* TODO(phase 3+): room detail + simulated call view + create room with host capacity */}
                <button className="btn">Join</button>
              </div>
            </article>
          ))}
          {rooms.length === 0 && <p className="muted">No rooms match this filter.</p>}
        </div>
      )}
    </div>
  )
}
