// hellosame safety core (v20). Pure rules + small integrations. See docs/SAFETY_DESIGN.md for the why.
// CLUE: nothing here reads messages, calls or camera frames. Inputs are account facts, reports and flags only.
import crypto from 'node:crypto'

const env = process.env
const prod = env.NODE_ENV === 'production'
const on = (v, dflt) => v === undefined || v === '' ? dflt : /^(1|true|yes|on)$/i.test(v)

// ---------- switches (the first three default ON in production, OFF in development so tests can exercise teens etc.) ----------
export const CONFIG = {
  adultsOnly: on(env.ADULTS_ONLY, prod),         // sign-ups under 18 refused (launch setting)
  trustGates: on(env.TRUST_GATES, prod),         // email + trust needed for messages / meeting / random video
  requireEmail: on(env.REQUIRE_EMAIL, prod),     // an email address is needed to sign up
  // launch switches: OFF in production until an adult runs the site, ages are really checked and trained moderators exist (docs/HELLOSAME_AI_BRIEF.md)
  liveEnabled: on(env.LIVE_ENABLED, !prod),      // live video, random chat, rooms and location. Off = the server refuses them all; nothing is deleted
  signupsOpen: on(env.SIGNUPS_OPEN, !prod),      // new accounts. Off = people who already have one can still sign in
  proxy: env.TRUST_PROXY || '',                  // 'cloudflare' -> client IP from CF-Connecting-IP; never trust X-Forwarded-For otherwise
  turnstileSite: env.TURNSTILE_SITE_KEY || '', turnstileSecret: env.TURNSTILE_SECRET || '',
  turnKeyId: env.TURN_KEY_ID || '', turnToken: env.TURN_KEY_API_TOKEN || '',
  mailKey: env.RESEND_API_KEY || '', mailFrom: env.MAIL_FROM || 'hellosame <hello@hellosame.com>',
  baseUrl: (env.PUBLIC_URL || '').replace(/\/$/, ''),
  // who runs the site (shown on Terms / Privacy). Never invented: empty until the operator fills them in.
  operator: { name: env.OPERATOR_NAME || '', email: env.CONTACT_EMAIL || '', country: env.OPERATOR_COUNTRY || '', host: env.HOSTING_PROVIDER || '' },
  mailDev: !prod && on(env.MAIL_DEV, true),      // development: emails are kept in memory and printed, never sent
}

// ---------- client network identity ----------
export function clientIp(req) {
  if (CONFIG.proxy === 'cloudflare' && req.headers['cf-connecting-ip']) return String(req.headers['cf-connecting-ip'])
  if (CONFIG.proxy === 'any' && req.headers['x-forwarded-for']) return String(req.headers['x-forwarded-for']).split(',')[0].trim()
  return String(req.socket?.remoteAddress || '')
}
// only a keyed hash of an address is ever stored (used to make bans stick), never the address itself
export const netHash = (secret, kind, v) => v ? crypto.createHmac('sha256', secret).update(kind + '\u0001' + v).digest('base64url').slice(0, 32) : ''

// ---------- report reasons: severity drives the moderator queue order and the fast lane ----------
export const REASONS = {
  child: { label: 'Child safety: someone may be under 18 or a child is at risk', sev: 4 },
  sexual: { label: 'Nudity or sexual content', sev: 3 },
  threat: { label: 'Threats or violence', sev: 3 },
  selfharm: { label: 'Someone may hurt themselves', sev: 3 },
  harassment: { label: 'Harassment or bullying', sev: 2 },
  hate: { label: 'Hate', sev: 2 },
  scam: { label: 'Scam or spam', sev: 1 },
  other: { label: 'Something else', sev: 1 },
}
export const severityOf = reason => {
  const k = String(reason || '').toLowerCase()
  if (REASONS[k]) return REASONS[k].sev
  if (/child|minor|under ?(13|16|18)|underage/.test(k)) return 4
  if (/sex|nud|naked|explicit|porn/.test(k)) return 3
  if (/threat|violen|self.?harm|suicid/.test(k)) return 3
  if (/harass|bully|hate|abuse/.test(k)) return 2
  return 1
}

// ---------- strikes: graduated, explained, appealable ----------
export const STRIKE_DAYS = 90 // strikes older than this no longer count
// n = active strikes AFTER adding this one; severe = moderator-confirmed child-safety / sexual / credible threat
export function ladder(n, severe) {
  if (severe || n >= 4) return { action: 'ban', label: 'Account suspended', cooldownMs: 0 }
  if (n === 3) return { action: 'cooldown', label: 'No random video for 7 days', cooldownMs: 7 * 86400e3 }
  if (n === 2) return { action: 'cooldown', label: 'No random video for 24 hours', cooldownMs: 86400e3 }
  return { action: 'warning', label: 'Warning', cooldownMs: 0 }
}

// ---------- trust: who may do what (docs/SAFETY_DESIGN.md table) ----------
// u: users row. strikes: active strike count. Returns { level, can: {...}, missing: [...] } with plain-language reasons.
export function trustOf(u, strikes = 0, t = Date.now()) {
  if (!u || u.banned) return { level: 'banned', can: {}, missing: ['This account is suspended.'] }
  const verified = !!u.email_verified, cooling = (u.cooldown_until || 0) > t
  const missingTrust = []
  if (!verified) missingTrust.push('Verify your email')
  if (!u.avatar) missingTrust.push('Add a profile photo')
  if (t - (u.created_at || t) < 86400e3) missingTrust.push('Your account needs to be a day old')
  if (strikes > 0) missingTrust.push('Wait until your recent warnings expire')
  if (cooling) missingTrust.push('Your break from random video ends ' + new Date(u.cooldown_until).toUTCString())
  if (!CONFIG.trustGates) return { level: 'trusted', gates: false, can: { message: true, meet: true, live: true, random: !cooling }, missing: cooling ? missingTrust.filter(x => /break/.test(x)) : [] }
  const level = verified ? (missingTrust.length ? 'verified' : 'trusted') : 'new'
  return { level, gates: true, can: { message: verified, meet: verified, live: verified, random: level === 'trusted' }, missing: missingTrust }
}

// ---------- video safety flags (from the person's own device: a flag, never a picture) ----------
export const FLAG_WINDOW = 10 * 60e3, FLAG_LIMIT = 3 // 3 outgoing flags in 10 min -> 24h break from random + a report for review

// ---------- Cloudflare Turnstile (bot check on sign-up / login / password reset) ----------
export async function turnstileOk(token, ip) {
  if (!CONFIG.turnstileSecret) return true
  if (!token) return false
  try {
    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ secret: CONFIG.turnstileSecret, response: String(token).slice(0, 2048), remoteip: ip || undefined }) })
    return !!(await r.json()).success
  } catch { return false }
}

// ---------- TURN (Cloudflare Realtime): short-lived credentials so calls connect on any network ----------
const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }]
export async function iceServers(fetchImpl = fetch) {
  if (!CONFIG.turnKeyId || !CONFIG.turnToken) return { iceServers: STUN, relay: false }
  try {
    const r = await fetchImpl(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(CONFIG.turnKeyId)}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { authorization: 'Bearer ' + CONFIG.turnToken, 'content-type': 'application/json' }, body: JSON.stringify({ ttl: 6 * 3600 }) })
    if (!r.ok) throw new Error('turn ' + r.status)
    const j = await r.json(), list = Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : []
    // port 53 is blocked by browsers (Cloudflare docs): drop those URLs so ICE doesn't wait on them
    const clean = list.map(s => ({ ...s, urls: [].concat(s.urls || []).filter(u => !/:53(\?|$)/.test(u)) })).filter(s => s.urls.length)
    return { iceServers: clean.length ? clean : STUN, relay: clean.length > 0 }
  } catch (e) { console.error('turn credentials failed:', e.message); return { iceServers: STUN, relay: false } }
}

// ---------- email (Resend HTTP API; development keeps mail in memory) ----------
export const outbox = [] // development only
export async function sendMail(to, subject, text) {
  if (CONFIG.mailKey) {
    const r = await fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: 'Bearer ' + CONFIG.mailKey, 'content-type': 'application/json' }, body: JSON.stringify({ from: CONFIG.mailFrom, to: [to], subject, text }) })
    if (!r.ok) throw new Error('Could not send the email. Try again in a minute.')
    return true
  }
  if (CONFIG.mailDev) { outbox.push({ to, subject, text, t: Date.now() }); if (outbox.length > 50) outbox.shift(); console.log(`[mail, development only] to ${to}: ${subject}\n${text}`); return true }
  throw new Error('Email is not set up on this server yet.')
}
export const validEmail = e => /^[^\s@]{1,64}@[^\s@]{1,255}\.[a-z]{2,24}$/i.test(String(e || '')) && String(e).length <= 254
export const tokenHash = t => crypto.createHash('sha256').update(String(t)).digest('base64url')

// ---------- security headers ----------
export function securityHeaders(req, res, next) {
  const ts = CONFIG.turnstileSite ? ' https://challenges.cloudflare.com' : ''
  res.setHeader('Content-Security-Policy', [
    "default-src 'self'", `script-src 'self' 'wasm-unsafe-eval'${ts}`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:", "media-src 'self' data: blob:", "font-src 'self'", "connect-src 'self' ws: wss:",
    `frame-src https://www.youtube-nocookie.com${ts}`, "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; '))
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'same-origin')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=()')
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  if (prod) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains')
  next()
}
