// hellosame backup: a consistent copy of the database (VACUUM INTO, safe while the site runs) + the uploads folder.
// Keeps the last 14 days. Run nightly (deploy/hellosame-backup.timer). Optional: BACKUP_RCLONE=r2:hellosame-backups copies off the server.
//   node scripts/backup.mjs            -> $KINDRED_DATA/../backups/YYYY-MM-DD/
// CLUE: evidence images (DATA_DIR/evidence) are backed up too, because moderators may need them for an appeal or a police request.
import { DatabaseSync } from 'node:sqlite'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'; import path from 'node:path'
const DATA = path.resolve(process.env.KINDRED_DATA || 'data'), OUT = path.resolve(process.env.BACKUP_DIR || path.join(DATA, '..', 'backups'))
const day = new Date().toISOString().slice(0, 10), dir = path.join(OUT, day)
fs.mkdirSync(dir, { recursive: true })
const dbFile = path.join(dir, 'kindred.db'); if (fs.existsSync(dbFile)) fs.rmSync(dbFile)
const db = new DatabaseSync(path.join(DATA, 'kindred.db'), { timeout: 10000 })
db.exec(`VACUUM INTO '${dbFile.replace(/'/g, "''")}'`); db.close()
for (const sub of ['uploads', 'evidence']) if (fs.existsSync(path.join(DATA, sub))) execFileSync('tar', ['-czf', path.join(dir, sub + '.tar.gz'), '-C', DATA, sub])
if (fs.existsSync(path.join(DATA, '.secret'))) fs.copyFileSync(path.join(DATA, '.secret'), path.join(dir, '.secret')) // needed so ban hashes keep matching after a restore
for (const d of fs.readdirSync(OUT).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().slice(0, -14)) fs.rmSync(path.join(OUT, d), { recursive: true, force: true })
if (process.env.BACKUP_RCLONE) execFileSync('rclone', ['copy', dir, process.env.BACKUP_RCLONE + '/' + day], { stdio: 'inherit' })
console.log('backup ok:', dir, fs.readdirSync(dir).join(', '))
