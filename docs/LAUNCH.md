# Putting hellosame on hellosame.com

You do the account and payment steps (only you can). Claude does the code. About 1–2 hours the first time.
Nothing here costs much: a server (~€5/month), the domain (~$10/year at cost), everything else has a free tier.

## What you're building
```
visitor ──HTTPS──> Cloudflare (your domain, TLS, bot check, CSAM scanning, caching)
                      │  Cloudflare Tunnel (outbound from your server: no open web ports)
                      ▼
               your server: hellosame (Node) + SQLite + uploads, nightly backups
calls:  person ⇄ person directly, or through Cloudflare TURN when a network blocks direct video
email:  Resend (verification + password reset)
```

## Step 1. The domain (Cloudflare)
1. Cloudflare dashboard → **Domain Registration → Register Domains** → search `hellosame.com`. (On 2026-12-22 the public registry had no record of hellosame.com, .app, .co, .net or .social, so they looked free. Confirm at checkout.)
2. Buy it. Cloudflare sells at cost and turns on DNS automatically.
3. Turn on: **SSL/TLS → Overview → Full (strict)**, **SSL/TLS → Edge Certificates → Always Use HTTPS** and **HSTS**.

## Step 2. A server
Any Ubuntu 24.04 VPS with 2+ GB RAM (4 GB recommended: the meaning model uses ~500 MB). Example: Hetzner CX22 (2 vCPU, 4 GB, ~€4–5/month). Pick a location near most of your users (Germany/Finland for UK/EU).
1. Create it with your SSH key (not a password).
2. Tell Claude the server's IP if you want help over SSH, or run the next step yourself.

## Step 3. Install hellosame on the server
```bash
ssh root@YOUR_SERVER_IP
git clone https://github.com/<you>/<repo>.git hellosame && cd hellosame && git checkout <the release branch>
bash deploy/setup.sh
```
It installs Node 24, a locked-down service, nightly backups and a firewall that only allows SSH.

## Step 4. The keys (all in Cloudflare except email)
Open `/etc/hellosame/hellosame.env` (`nano /etc/hellosame/hellosame.env`) and fill in:
| Setting | Where to get it | Cost |
|---|---|---|
| `KINDRED_ADMINS` | your hellosame handle (you'll be the moderator) | – |
| `OPERATOR_NAME`, `CONTACT_EMAIL`, `HOSTING_PROVIDER` | you: your real name (or company) and a contact address. Shown on the Terms and Privacy pages, which say "not filled in yet" until you set them. Cloudflare Email Routing can forward `hello@hellosame.com` to your own inbox for free. | – |
| `TURN_KEY_ID`, `TURN_KEY_API_TOKEN` | Cloudflare → **Realtime → TURN Server → Create** | 1,000 GB/month free, then $0.05/GB |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET` | Cloudflare → **Turnstile → Add widget** (domain hellosame.com, mode Managed) | free |
| `RESEND_API_KEY`, `MAIL_FROM` | resend.com → add domain hellosame.com → it shows DNS records → add them in Cloudflare DNS → API Keys | free tier |

Then `systemctl restart hellosame`. Never paste these keys in chat or commit them.

## Step 5. Connect the domain (Cloudflare Tunnel)
1. Cloudflare → **Zero Trust → Networks → Tunnels → Create a tunnel** → type **Cloudflared** → name `hellosame`.
2. It shows an install command for Debian/Ubuntu: run it on your server.
3. **Public hostname**: `hellosame.com` → service `HTTP` → `localhost:3001`. Add `www` too if you like.
4. Open https://hellosame.com. Video, WebSockets and uploads all work through the tunnel.

## Step 6. Safety switches in Cloudflare (do not skip)
1. **Caching → Configuration → CSAM Scanning Tool → enable** (needs a verified email). Every uploaded image served through Cloudflare is compared with known child-abuse image hashes. Cloudflare reports matches to NCMEC and emails you. If it emails you: remove the account (Moderation → Confirmed serious: ban) and keep the evidence.
2. **Security → WAF → Rate limiting rules**: one rule, `/api/` paths, 300 requests per 1 minute per IP → Block. (The app has its own limits too; this stops floods before they reach your server.)
3. **Security → Bots → Bot Fight Mode: on.**

Note: the first start downloads two small open models (text meaning ~90 MB, image safety check ~85 MB) into `/var/lib/hellosame/models`. Until the image model is ready, uploads are refused (on purpose): give it a minute after the first start.

## Step 7. Before you invite anyone
- Sign up yourself at hellosame.com, verify your email, add a photo. You're the moderator (Moderation appears in the menu).
- Do a real two-device call (phone on mobile data + laptop on Wi-Fi) to prove TURN works.
- Read `docs/SAFETY_DESIGN.md` "Legal": write the UK Online Safety Act illegal-content risk assessment (Ofcom has a free tool and templates). Claude can draft it with you.
- Invite friends only, at first. Check the Moderation page daily.

## Updating later
```bash
ssh root@YOUR_SERVER_IP && cd hellosame && git pull && bash deploy/setup.sh   # re-runs safely; keeps your data and keys
```
## Restoring a backup
Backups are in `/var/lib/hellosame/backups/YYYY-MM-DD/` (14 days kept). To restore: `systemctl stop hellosame`, copy `kindred.db` and `.secret` into `/var/lib/hellosame/data/`, untar `uploads.tar.gz` and `evidence.tar.gz` there, `chown -R hellosame:hellosame /var/lib/hellosame`, `systemctl start hellosame`. Off-server copies: set `BACKUP_RCLONE` (Cloudflare R2, 10 GB free).
