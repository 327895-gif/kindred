// Age safety (pure, no database). See docs/CHECKPOINT.md "Age safety".
// CLUE: date of birth is SELF-REPORTED. This is a separation rule, not age verification: it keeps honest teens and adults apart
//       and gives moderators something to act on when a report says someone lied. Never describe it as "verified".
// Bands: 'adult' (18+), 'teen' (13-17), 'child' (under 13: no account allowed), 'unknown' (no date of birth yet).
// Rules: people only ever see, follow, message, call or share a room with people in THEIR OWN band.
//        Teens get no 1:1 video with anyone (no Go live, no random chat, no 2-person rooms), no in-person events, no location.
export const MIN_AGE = 13, ADULT = 18

/** 'YYYY-MM-DD' -> { y, m, d } or null if it is not a real, past date within 120 years */
export function parseDob(s, t = Date.now()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '').trim()); if (!m) return null
  const y = +m[1], mo = +m[2], d = +m[3], dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null
  if (dt.getTime() > t || y < new Date(t).getUTCFullYear() - 120) return null
  return { y, m: mo, d }
}
export function ageOn(dob, t = Date.now()) {
  const p = parseDob(dob, t); if (!p) return null
  const n = new Date(t); let a = n.getUTCFullYear() - p.y
  if (n.getUTCMonth() + 1 < p.m || (n.getUTCMonth() + 1 === p.m && n.getUTCDate() < p.d)) a--
  return a
}
export function bandOfDob(dob, t) { const a = ageOn(dob, t); return a == null ? 'unknown' : a >= ADULT ? 'adult' : a >= MIN_AGE ? 'teen' : 'child' }
export const bandOf = u => bandOfDob(u?.dob)
/** can these two accounts interact at all? Only adult<->adult and teen<->teen. */
export const sameBand = (a, b) => { const x = bandOf(a); return (x === 'adult' || x === 'teen') && x === bandOf(b) }
/** 1:1 video with strangers (Go live, requests, random chat, 2-person rooms): adults only */
export const canOneToOne = u => bandOf(u) === 'adult'
