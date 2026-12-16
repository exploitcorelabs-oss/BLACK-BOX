# BLACK BOX: The Northstar Incident

A browser-based cyber range with a live admin panel. Teams compete across **three rounds** that all feed one combined scoreboard:

1. **The Northstar Incident** — an incident response investigation. Teams play the response team at **Northstar Health**, a fictional clinic where patient appointments were altered overnight, and work through emails, sign-in records, schedules, access logs and chat messages to find out what happened and recommend a response.
2. **The bank heist** — five intentionally vulnerable bank-branch web apps, each in its own hardened Docker container. Teams find and exploit a real web vulnerability in each branch to capture its flag. The first team to clear all five wins the heist.
3. **Brain teasers** — short, self-contained cybersecurity puzzles (encoding, classic ciphers, log analysis, phishing spotting) with server-checked answers and optional hints.

All three rounds are tracked together: one overall score per team, one leaderboard, and per-round breakdowns in the admin dashboard.

The investigation and the brain teasers use only made-up names, systems and `.example` addresses and touch no real system. The bank heist deploys **deliberately vulnerable software**: run those containers only on an isolated range you control, never on a shared or production host, and only for an authorised event. See [`banks/README.md`](banks/README.md) for the isolation model and the intended solutions.

- **Game:** `/`, built with React (Vite).
- **Admin panel:** `/admin`, with an e-mail and password account. The first person to sign up there becomes the admin, and sign-up closes straight after.
- **Server:** Node.js with Express. It stores teams and progress across all three rounds, checks every answer, bank flag and teaser answer, and computes the combined score. Answers, hints, bank flags and the final flag never reach players' browsers until they have earned them.
- **Bank branches:** five standalone Node containers, started with their own `banks/docker-compose.banks.yml`. They are isolated from the main app and from each other.

## Requirements

- Node.js 20.19 or newer (22 LTS recommended), or Docker.
- About 100 MB of RAM. One small VPS handles a class or a typical event.

## Quick start (development)

```bash
npm install
cp .env.example .env
node --env-file=.env --watch server/index.js   # API on http://127.0.0.1:3000
npm run dev                     # React app on http://localhost:5173 (proxies /api to the server)
```

Open <http://localhost:5173> to play and <http://localhost:5173/admin> for the admin panel.

Run the tests with `npm test`.

## Deploying on a VPS

### Option A: Docker (simplest)

```bash
git clone https://github.com/exploitcorelabs-oss/BLACK-BOX.git /opt/blackbox
cd /opt/blackbox
cp .env.example .env
docker compose up -d --build
```

The app listens on `127.0.0.1:3000`. Team data lives in the `blackbox-data` Docker volume and survives restarts and rebuilds. Put nginx in front of it (below) for HTTPS.

### Option B: Node with systemd

```bash
sudo useradd --system --home /opt/blackbox blackbox
sudo git clone https://github.com/exploitcorelabs-oss/BLACK-BOX.git /opt/blackbox
cd /opt/blackbox
sudo npm ci && sudo npm run build && sudo npm prune --omit=dev
sudo cp .env.example .env
sudo mkdir -p data && sudo chown -R blackbox:blackbox data .env
sudo cp deploy/blackbox.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now blackbox
```

Check it with `systemctl status blackbox` and `journalctl -u blackbox -f`.

### HTTPS with nginx

```bash
sudo cp deploy/nginx.conf /etc/nginx/sites-available/blackbox   # edit server_name
sudo ln -s /etc/nginx/sites-available/blackbox /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d game.example.com
```

Keep `TRUST_PROXY=1` in `.env` when nginx is in front, so rate limits see players' real IP addresses. Expose ports 80 and 443 for the main app (for example `ufw allow 'Nginx Full'`), and if you run the bank heist, also the bank ports: `sudo ufw allow 8101:8105/tcp`.

### The bank heist round

The five vulnerable branches run from their own compose file so they stay separate from the main app:

```bash
cd /opt/blackbox/banks
docker compose -f docker-compose.banks.yml up -d --build

# Publish the ports via nginx (the branches sit on internal networks, so
# Docker can't publish their ports directly — the host proxies to them):
sudo cp /opt/blackbox/deploy/nginx-banks.conf /etc/nginx/sites-available/blackbox-banks
sudo ln -s /etc/nginx/sites-available/blackbox-banks /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

sudo ufw allow 8101:8105/tcp        # only if ufw is enabled on your host
```

Teams then reach each branch by host and port, for example `http://YOUR_SERVER:8101/`. Every container runs read-only as a non-root user, with all Linux capabilities dropped, strict memory/CPU/process limits, and on its own internal Docker network with no outbound access, so even a full compromise of one branch stays inside that container. Read [`banks/README.md`](banks/README.md) before an event for the isolation details, how to change each flag, and the intended exploit for each branch.

Stop and wipe the heist with `docker compose -f docker-compose.banks.yml down`. Branch state is in-memory only, so it resets on restart.

### Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `ADMIN_EMAIL` | none | Optional. When set, only this e-mail may create the first admin account. |
| `PORT` | `3000` | Port to listen on. |
| `HOST` | `127.0.0.1` | Address to bind. Use `0.0.0.0` inside Docker. |
| `DATA_DIR` | `./data` | Where `db.json` (teams, progress, settings, activity) is stored. |
| `TRUST_PROXY` | off | Set to `1` behind nginx. |

### Backups and updates

- **Back up** `data/db.json` (or the Docker volume) before and after an event. It is a single small JSON file.
- **Update:** `git pull`, then `docker compose up -d --build`, or `npm ci && npm run build && sudo systemctl restart blackbox`.
- **Fresh event:** stop the server, move `data/db.json` somewhere safe, and start it again.

## Running a challenge from the admin panel

**Claim the admin account first.** On a fresh server, open `/admin` straight after deploying and create your account with your e-mail and a password of at least 10 characters. That first account becomes the admin and sign-up closes, so do it before you share the link (or set `ADMIN_EMAIL` so nobody else can claim it). Passwords are stored as scrypt hashes, sessions last 12 hours, and you can change your password from the panel's **Password** button.

Locked out? Stop the server, run `npm run reset-admin` (or `docker compose run --rm blackbox node server/reset-admin.js`), start it again and create the account anew. Teams and scores are kept.

The panel refreshes every 5 seconds and shows:

- **Summary:** teams, how many are playing, finished teams, flags captured, average score and hints used.
- **Challenge controls:**
  - **Challenge running / paused.** While paused, teams can still read evidence but cannot start, answer, use hints or submit flags. Pause before the start, then resume it so everyone starts together.
  - **Registration open.** Close it once all teams have joined.
  - **Show leaderboard to teams.** Finished teams then see a live leaderboard on their debrief.
  - **Teams can reset themselves.** Off for competitions, so a team cannot wipe its hint penalties. Turn it on for practice sessions.
  - **Time limit** for every team, in minutes.
- **Announcement:** a message shown at the top of every team's screen, with a sound. Teams pick it up within 10 seconds.
- **Welcome voice:** type (or keep the default) a short welcome and broadcast it. Every team's browser speaks it aloud with the Web Speech API — no audio files. Use it to open the arena. Teams pick it up within 10 seconds, and each broadcast is spoken once per team.
- **Teams:** status, combined score, per-round progress (the six investigation stages and flag, the five bank branches, and the brain teasers), hints, wrong answers, time used and time left, plus a trophy on the team that won the heist. For each team: **+5 min**, **+15** (extra time), **Rename**, **Reset** (erase its progress) and **Delete**. Reset and Delete ask for confirmation.
- **Solves by challenge:** how many teams have solved each investigation stage, each bank branch and each teaser, which shows where teams get stuck.
- **Activity:** a live feed of registrations, solves, hints, wrong flag attempts, flag captures and admin actions.
- **Export CSV:** the scoreboard with ranks, the combined total and each round's score (investigation, banks, teasers), heist status, hints, attempts and times.

## Game flow

1. Enter a team name. Names are unique; the team's progress is saved on the server, and the browser keeps a private team token, so a refresh restores everything.
2. Read or skip the four-scene story briefing. It can be reopened at any time from the header.
3. Read the mission screen and start the countdown (90 minutes by default).
4. Solve six stages. Each unlocks only after the previous one is answered correctly:
   1. **Spot the bait**: a suspicious email.
   2. **Who signed in?**: shift schedule and sign-in log.
   3. **Where did the account go?**: system map and access events.
   4. **What changed?**: change log and staff chat.
   5. **What should happen first?**: pick the three best response actions.
   6. **Final report**: a short structured incident report, partly pre-filled from earlier answers.
5. Submit the final flag. After three wrong attempts a team may continue without it.
6. See the score, the intended solution and the debrief.

The timer creates urgency but never stops a team from finishing. After it reaches zero it counts overtime.

## Scoring

Every round feeds one combined total, shown in each team's HUD, on the leaderboard and in the admin dashboard.

**Investigation (out of 100)**

| Item | Points |
| --- | --- |
| Stage 1 | 10 |
| Stage 2 | 15 |
| Stage 3 | 15 |
| Stage 4 | 15 |
| Stage 5 | 20 |
| Stage 6, final report (3 per correct field) | 15 |
| Correct final flag | 10 |
| Each investigation hint | −2, at most −12 in total |

**Bank heist** — 50 points per branch captured (5 branches = 250), minus 2 per bank hint used. The first team to capture all five branches is flagged as the heist winner.

**Brain teasers** — 25 points per teaser solved (4 teasers = 100), minus 2 per teaser hint used.

**Combined total: up to 450.** No round or the overall score ever drops below zero.

## Sound

All sound effects are synthesised live with the Web Audio API, so there are no audio files. Correct answers, wrong answers, hints, stage unlocks, bank and teaser captures, announcements and timer milestones each have their own sound. Faint random "anomaly" sounds play during the investigation, and capturing the flag plays a deliberately strange sequence. The welcome voice uses the Web Speech API instead. Teams can switch sound off from the header.

## Project structure

```
server/content.js     ALL game content: investigation, bank branches, teasers, arena welcome, scoring, flags, debrief
server/game.js        Answer checking, combined scoring, round logic, and what each player may see
server/store.js       JSON-file storage (atomic writes)
server/auth.js        Admin accounts: first sign-up becomes admin, scrypt password hashes, sessions
server/reset-admin.js Removes admin accounts if you are locked out
server/index.js       Express server: team API, admin API (incl. welcome broadcast), security headers, rate limits
client/src/game/      React game screens (investigation + rounds.jsx for banks and teasers)
client/src/admin/     React admin panel
client/src/sound.js   Synthesised sound effects
client/src/styles.css Styles (dark navy, cyan and amber; responsive; reduced-motion aware)
banks/                Five vulnerable bank branches, their Dockerfiles and docker-compose.banks.yml (see banks/README.md)
test/                 Server tests (node --test)
deploy/               nginx and systemd examples
Dockerfile, docker-compose.yml
```

## Instructor notes

- **Changing the content or the flag.** Edit `server/content.js` and restart the server. The flag is `flag.answer` near the top. Flag matching ignores capitalisation and surrounding whitespace, but the text itself must match exactly.
- **Answers stay on the server.** Players' browsers receive only the evidence and questions. Hints arrive when a team pays for them, explanations after a stage is solved, and the full solution and flag only after a team finishes. Answer and flag submissions are rate-limited per team, and admin login attempts are rate-limited per IP address.
- **Accessibility.** All controls work with the keyboard, focus is clearly visible, screen changes and feedback are announced to screen readers, and animations are disabled for players who prefer reduced motion.
