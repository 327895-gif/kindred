# Kindred

Social discovery site: meet people one-to-one on video, browse a mixed Explore feed, join communities, go to events, message people.

```bash
npm install
npm start          # http://localhost:3001  (one process serves the site, API and live video signaling)
npm run dev        # same, restarts on server changes
npm test           # API + browser-UI tests (temp database, never touches data/)
python3 port.py    # regenerate index.html + public/app.js + public/styles.css from reference/ (only if the reference changes)
```

Data lives in `data/` (SQLite + uploads). It is git-ignored. Delete the folder to reset everything.
To read user reports set `KINDRED_ADMINS=yourhandle npm start` and open `/api/admin/reports` while signed in as that handle.

Read `docs/CHECKPOINT.md` before changing anything.
