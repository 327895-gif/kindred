// CLUE: the single icon set. Add paths here; never use emoji or glyph characters as icons.
const P = {
  home:'M3 11l9-8 9 8M5 10v10h14V10',
  compass:'M12 21a9 9 0 100-18 9 9 0 000 18zM15.5 8.5l-2 5-5 2 2-5z',
  users:'M16 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M9.5 10a3.5 3.5 0 100-7 3.5 3.5 0 000 7M21 20v-2a4 4 0 00-3-3.9M16 3.1a3.5 3.5 0 010 6.8',
  calendar:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  message:'M4 5h16v11H9l-5 4z',
  user:'M12 12a4 4 0 100-8 4 4 0 000 8M4 21a8 8 0 0116 0',
  bookmark:'M6 3h12v18l-6-4-6 4z',
  bell:'M6 17V11a6 6 0 0112 0v6l2 2H4zM10 21h4',
  settings:'M12 15a3 3 0 100-6 3 3 0 000 6M19 12a7 7 0 00-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 00-2-1.2L14.2 3h-4l-.4 2.7a7 7 0 00-2 1.2l-2.3-1-2 3.4 2 1.5a7 7 0 000 2.4l-2 1.5 2 3.4 2.3-1a7 7 0 002 1.2l.4 2.7h4l.4-2.7a7 7 0 002-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z',
  search:'M11 18a7 7 0 100-14 7 7 0 000 14M20 20l-4-4',
  shield:'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
}
export default function Icon({ name, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  )
}
