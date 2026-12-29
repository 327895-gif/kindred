// KINDRED database (SQLite via Node's built-in node:sqlite, so there is NO native module to compile). Needs Node >= 22.5.
// One file on disk: data/kindred.db. Uploaded media goes in data/uploads/.
// CLUE: ids are TEXT. users.id is the lowercase handle (3-24 chars: a-z 0-9 . _ -) and never changes.
// CLUE: JSON columns (interests, settings, signals) are parsed in server/index.js. Deleting a user cascades to everything they own.
// TODO(scale): move to Postgres when there is more than one server; add pagination to /api/bootstrap.
let DatabaseSync
try { ({ DatabaseSync } = await import('node:sqlite')) } catch { console.error(`Kindred needs Node 22.5 or newer (this is ${process.version}). Run: nvm install 22 && nvm use 22`); process.exit(1) }
import fs from 'node:fs'
import path from 'node:path'

export const DATA_DIR = process.env.KINDRED_DATA || path.resolve('data')
fs.mkdirSync(path.join(DATA_DIR, 'uploads'), { recursive: true })
export const db = new DatabaseSync(path.join(DATA_DIR, 'kindred.db'))
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')

db.exec(`
CREATE TABLE IF NOT EXISTS users(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, bio TEXT NOT NULL DEFAULT '', interests TEXT NOT NULL DEFAULT '[]',
  accent TEXT NOT NULL DEFAULT '#ff8a6b', settings TEXT NOT NULL DEFAULT '{}', signals TEXT NOT NULL DEFAULT '{}',
  salt TEXT NOT NULL, hash TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(
  token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS follows(
  follower TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, followee TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(follower, followee));
CREATE TABLE IF NOT EXISTS communities(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL, topic TEXT NOT NULL, visibility TEXT NOT NULL DEFAULT 'public',
  creator TEXT REFERENCES users(id) ON DELETE SET NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS community_members(
  community_id TEXT NOT NULL REFERENCES communities(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member', status TEXT NOT NULL DEFAULT 'member', joined_at INTEGER NOT NULL,
  PRIMARY KEY(community_id, user_id));
CREATE TABLE IF NOT EXISTS posts(
  id TEXT PRIMARY KEY, author TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  community_id TEXT REFERENCES communities(id) ON DELETE CASCADE, kind TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '', media TEXT NOT NULL DEFAULT '', interests TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS post_likes(
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(post_id, user_id));
CREATE TABLE IF NOT EXISTS post_saves(
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(post_id, user_id));
CREATE TABLE IF NOT EXISTS comments(
  id TEXT PRIMARY KEY, post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  author TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, parent_id TEXT, text TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS community_messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT, community_id TEXT NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  author TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS events(
  id TEXT PRIMARY KEY, title TEXT NOT NULL, description TEXT NOT NULL, starts_at INTEGER, date_label TEXT NOT NULL,
  place TEXT NOT NULL, host TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at INTEGER NOT NULL, reminded INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS event_rsvps(
  event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(event_id, user_id));
CREATE TABLE IF NOT EXISTS event_messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT, event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  author TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS dms(
  id INTEGER PRIMARY KEY AUTOINCREMENT, sender TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, text TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS rooms(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', type TEXT NOT NULL, capacity INTEGER NOT NULL,
  host TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, topic TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS notifications(
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL,
  title TEXT NOT NULL, text TEXT NOT NULL DEFAULT '', ref TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS reports(
  id INTEGER PRIMARY KEY AUTOINCREMENT, reporter TEXT REFERENCES users(id) ON DELETE SET NULL, target_type TEXT NOT NULL,
  target_id TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL, details TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS blocks(
  blocker TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, blocked TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(blocker, blocked));
CREATE TABLE IF NOT EXISTS conv_requests(
  from_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, to_user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL, PRIMARY KEY(from_user, to_user));
CREATE INDEX IF NOT EXISTS idx_dms_pair ON dms(sender, recipient);
CREATE INDEX IF NOT EXISTS idx_comments_post ON comments(post_id);
CREATE INDEX IF NOT EXISTS idx_posts_created ON posts(created_at);
CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id, id);
`)

// CLUE: additive migrations. Existing databases keep their data; new columns are added once.
function addCol(table, col, def) {
  const have = db.prepare(`PRAGMA table_info(${table})`).all().some(c => c.name === col)
  if (!have) db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`)
}
addCol('notifications', 'by_id', "TEXT NOT NULL DEFAULT ''") // whose face to show
addCol('users', 'avatar', "TEXT NOT NULL DEFAULT ''")
addCol('users', 'hello', "TEXT NOT NULL DEFAULT ''") // hello clip: <name>.webp, with its still beside it as <name>.jpg
addCol('users', 'hello_at', 'INTEGER NOT NULL DEFAULT 0')
addCol('users', 'banner', "TEXT NOT NULL DEFAULT ''")
addCol('users', 'banner_style', "TEXT NOT NULL DEFAULT '{}'")
addCol('users', 'profile_accent', "TEXT NOT NULL DEFAULT ''")
addCol('rooms', 'visibility', "TEXT NOT NULL DEFAULT 'public'")
addCol('rooms', 'theme', "TEXT NOT NULL DEFAULT '#b8a0f2'")
addCol('rooms', 'rules', "TEXT NOT NULL DEFAULT ''")
addCol('rooms', 'locked', 'INTEGER NOT NULL DEFAULT 0')
addCol('rooms', 'tags', "TEXT NOT NULL DEFAULT '[]'")
// v13: room covers (camera photo / upload / host's profile picture / theme only) + opt-in join counts
addCol('rooms', 'cover', "TEXT NOT NULL DEFAULT ''")
addCol('rooms', 'cover_kind', "TEXT NOT NULL DEFAULT 'theme'")
addCol('rooms', 'show_joins', 'INTEGER NOT NULL DEFAULT 1')
db.exec('CREATE TABLE IF NOT EXISTS room_joins(room_id TEXT NOT NULL, user_id TEXT NOT NULL, PRIMARY KEY(room_id, user_id))')
// v14: optional, user-entered location for the "nearby" filters (town/city + country). loc_share: city | country | none
addCol('users', 'city', "TEXT NOT NULL DEFAULT ''")
addCol('users', 'country', "TEXT NOT NULL DEFAULT ''")
addCol('users', 'loc_share', "TEXT NOT NULL DEFAULT 'none'")
// v15: people you've met (1:1 calls + rooms). One row per (you, them); only you ever see your rows.
db.exec(`CREATE TABLE IF NOT EXISTS met(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, other_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, label TEXT NOT NULL DEFAULT '', first_at INTEGER NOT NULL, last_at INTEGER NOT NULL, times INTEGER NOT NULL DEFAULT 1, hidden INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(user_id, other_id))`)
// v15: onboarding. Existing accounts count as onboarded (DEFAULT 1); new sign-ups are inserted with 0.
addCol('users', 'onboarded', 'INTEGER NOT NULL DEFAULT 1')
// v15: events get a structured place (for the nearby filters) and RSVPs get a status (going | interested)
addCol('events', 'mode', "TEXT NOT NULL DEFAULT ''")
addCol('events', 'country', "TEXT NOT NULL DEFAULT ''")
addCol('events', 'city', "TEXT NOT NULL DEFAULT ''")
addCol('events', 'venue', "TEXT NOT NULL DEFAULT ''")
addCol('event_rsvps', 'status', "TEXT NOT NULL DEFAULT 'going'")
// v15: moderation. Banned accounts cannot sign in and disappear for everyone; reports get a review status.
addCol('users', 'banned', 'INTEGER NOT NULL DEFAULT 0')
addCol('reports', 'status', "TEXT NOT NULL DEFAULT 'open'")
addCol('reports', 'action', "TEXT NOT NULL DEFAULT ''")
addCol('reports', 'resolved_by', "TEXT NOT NULL DEFAULT ''")
addCol('reports', 'resolved_at', 'INTEGER')
addCol('reports', 'snapshot', "TEXT NOT NULL DEFAULT '{}'")
// v16: recommendation learning. One row per (user, key): key 'i:<canonical interest>' or 'p:<userId>'. w fades with time (see server/recs.js).
db.exec('CREATE TABLE IF NOT EXISTS affinity(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, key TEXT NOT NULL, w REAL NOT NULL, t INTEGER NOT NULL, PRIMARY KEY(user_id, key))')
// v17: age safety. dob = 'YYYY-MM-DD' typed by the user ('' = not given yet: such accounts can't contact or be contacted).
//      Never sent to any browser. The age group (adult 18+ / teen 13-17) is worked out from it on every request (server/age.js).
addCol('users', 'dob', "TEXT NOT NULL DEFAULT ''")
// v18: Connection Lattice. Provenance for learned weights + the user's own corrections and vibe tags. See server/lattice.js.
addCol('affinity', 'src', "TEXT NOT NULL DEFAULT '{}'")  // {"like":3,"call":1,...}: what taught it, shown to the user
db.exec(`CREATE TABLE IF NOT EXISTS interest_feedback(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, concept TEXT NOT NULL, verdict TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY(user_id, concept))`) // verdict: rejected ("not me")
db.exec(`CREATE TABLE IF NOT EXISTS concept_facets(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, concept TEXT NOT NULL, facet TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY(user_id, concept, facet))`) // vibe tags on your OWN interests
db.exec(`CREATE TABLE IF NOT EXISTS rec_feedback(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, other_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, verdict TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY(user_id, other_id))`) // less | more
// v19 Resonance (server/meaning.js): meaning vectors of PUBLISHED things only, and sides people chose not to be matched on
db.exec(`CREATE TABLE IF NOT EXISTS meaning(key TEXT PRIMARY KEY, hash TEXT NOT NULL, vec BLOB NOT NULL, t INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS meaning_mute(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, vec BLOB NOT NULL, label TEXT NOT NULL DEFAULT '', t INTEGER NOT NULL)`)
// v20 safety (server/safety.js, docs/SAFETY_DESIGN.md)
addCol('users', 'email', "TEXT NOT NULL DEFAULT ''")            // never shown to anyone else
addCol('users', 'email_verified', 'INTEGER NOT NULL DEFAULT 0')
addCol('users', 'cooldown_until', 'INTEGER NOT NULL DEFAULT 0') // no random video until then
addCol('reports', 'severity', 'INTEGER NOT NULL DEFAULT 1')
addCol('reports', 'evidence', "TEXT NOT NULL DEFAULT '{}'")     // { frame: file in DATA_DIR/evidence (never public), chat: [...] }
db.exec(`CREATE TABLE IF NOT EXISTS tokens(hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, email TEXT NOT NULL DEFAULT '', expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS strikes(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, reason TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', severe INTEGER NOT NULL DEFAULT 0, action TEXT NOT NULL, report_id INTEGER, by TEXT NOT NULL, created_at INTEGER NOT NULL, removed INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS appeals(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, strike_id INTEGER, text TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', answer TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, resolved_at INTEGER);
CREATE TABLE IF NOT EXISTS video_flags(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, dir TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS user_net(user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, hash TEXT NOT NULL, last_seen INTEGER NOT NULL, PRIMARY KEY(user_id, kind, hash));
CREATE TABLE IF NOT EXISTS net_bans(kind TEXT NOT NULL, hash TEXT NOT NULL, user_id TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL, PRIMARY KEY(kind, hash));
CREATE TABLE IF NOT EXISTS mod_log(id INTEGER PRIMARY KEY AUTOINCREMENT, by TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_strikes_user ON strikes(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_flags_user ON video_flags(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)`)
