# NACES Alumni App — ND 2005 & HND 2008 Sets, FEDPONEK

Members' portal for the NACES ND 2005 / HND 2008 alumni of Federal Polytechnic Nekede, Owerri.
Next.js 15 + self-hosted PostgreSQL + local file storage, for the Hostinger VPS.

## Stage 1 (this build) — members & finance

**Members**
- Register (name, email, phone, set: ND 2005 / HND 2008 / both, department, matric no.)
- Cannot log in until an executive verifies them (approve / reject with reason / suspend)
- Dashboard: amount owed, total billed, confirmed payments, slips awaiting confirmation,
  an itemised "what makes up what I owe" table and a full statement of charges
- Make a payment: tick the items being paid (amount auto-fills), upload the slip (JPG/PNG/WEBP/PDF, max 5 MB),
  add reference and note. Voluntary contributions/donations are paid the same way.
- My payments: history, status, Fin Sec notes, and exactly which charges each payment cleared

**Financial Secretary** (also Administrator)
- Payment types: add/edit/deactivate — monthly dues, levies, contributions, donations, other.
  Each is *billed monthly*, *billed once when raised*, or *voluntary*.
- Bill members: monthly dues for a chosen month (a member can never be billed twice for the same month),
  or a one-off levy with a reason (e.g. burial levy) — to all verified members or selected members
- Confirm payments: view slip, confirm, or reject with a note. "Undo" sends a mistaken review back to pending.
- Member balances: who owes what; open a member to see their statement, record a cash/POS payment,
  or void a charge billed in error
- Overview: total received, outstanding, collection per billing, money received per payment type

**Administrator**: everything above plus assigning roles (Member / Financial Secretary / Publicity Secretary / Administrator) and suspending members.

## Stage 2 — Announcements & News

- **Publicity Secretary (PRO)** role (assign it under *Members & verification*). The PRO and Administrator can post.
- Two kinds of post: **Announcements** (official notices) and **News** (stories about members and events)
- Optional cover picture, **Urgent** flag (red banner on every member's dashboard until they open it), **Pin to top**,
  an optional "remove from feed after" date, and comments on/off per post
- Save as draft first, publish when ready; unpublish, edit or delete later
- Members see an unread count in the menu, "New" badges, and the latest posts on their dashboard
- Members can comment and delete their own comments; the PRO/Admin can remove any comment
- *Manage posts* shows how many members have opened each post (e.g. "34 of 52")

### How balances are worked out
Confirmed dues payments are applied oldest-first: first to the items the member ticked, then to their oldest unpaid
items. Overpayment is held as credit and automatically clears the next charge. Balances are always recomputed from the
records, so voiding a charge or undoing a confirmation keeps the books correct. Every finance action is written to `audit_log`.

## Stage 3 — Elections

- **Electoral Committee** role (assign under *Members & verification*). The committee (and Administrator) runs elections.
- Create an election with opening/closing times (Nigeria time). Standard positions are added for you
  (President, Vice President, Secretary, Financial Secretary, Treasurer, PRO); add or remove positions as needed.
- Add contestants from the verified members, with optional manifesto and photo. A member can contest only one position.
- **Who can vote is set per election**: all verified members, only members who owe nothing, or members owing no more than ₦X.
  It is checked at the moment of voting, so a member who pays (and the Fin Sec confirms) can still vote before closing.
- Publish → members see the contestants; voting opens and closes automatically at the set times.
  The ballot is locked once voting starts (a contestant can still be marked withdrawn/disqualified).
- Members choose one contestant per position or Abstain, review, then submit. One vote per member; it can't be changed.
- **Secret ballot**: the app records *that* a member voted, never *who they voted for*.
- Vote counts stay hidden, even from the committee, until voting closes (unless "show running results" is switched on).
- The committee can close voting early, then **Declare results**: winners are shown to all members and an urgent,
  pinned announcement listing the winners is posted automatically. Ties are shown as ties for the committee to resolve.

## Stage 4 — Library

- **Secretary** role (assign under *Members & verification*). The Secretary, PRO and Administrator manage the Library.
- **Documents**: PDF, Word, Excel, PowerPoint or images up to 20 MB, filed under Constitution & bye-laws, Minutes,
  Financial reports, Reports & letters, Forms or Other, with an optional date (e.g. the meeting date).
  Each file is checked to be what its name says. Mark a document **Executives only** to hide it from ordinary members.
  Members can search, filter by category, view PDFs in the browser and download; downloads are counted.
- **Photo albums**: create an album per event and upload many photos at once (one by one with a progress bar, so it
  works on slow connections). Photos are turned upright, resized to max 2000px, given small thumbnails to save members'
  data, and their **location (GPS) data is removed**. Members browse full-screen (arrow keys / swipe buttons) and download.
  Managers can choose the album cover and delete photos or whole albums.

## Stage 5 — Meetings (self-hosted LiveKit, no outside service)

- The **Secretary** and **Administrator** schedule meetings: title, date/time, expected length, agenda, and who can attend —
  **Board / executives only** or **All members**. Ordinary members never see executive meetings.
- A **Join** button (plus a dashboard banner and menu count) appears 15 minutes before the start.
- In the room: camera, microphone, **screen sharing**, **chat**, grid/speaker view (cameras start OFF to save data).
  **Raise hand** puts members in a queue in the order they raised; the **People** panel shows who's in and who's speaking.
- **Hosts** (the person who called the meeting, Secretary, Administrator) can lower hands, mute a member's mic,
  remove a member, and **End meeting for everyone** (nobody can rejoin). A meeting nobody ends closes itself 3 hours after its planned finish.
- **Attendance** is recorded automatically — who joined and when — for minutes and quorum.
- Camera and microphone only work over **HTTPS**, so the app must be on its domain (naces.jobtins.com).
  See *Setting up the meeting server* below.

## Stage 6 — Shop

- The **Financial Secretary** and **Administrator** manage the shop (*Shop orders* in the Finance menu).
- **Products**: name, category, price, up to 6 pictures (resized automatically), optional choices such as
  sizes ("S, M, L, XL"), and stock — or leave stock blank for made-to-order items. Hide a product to take it off the shop.
- **Members**: browse, pick a size and quantity, add to cart, check out (pick up or delivery), then pay by bank
  transfer and upload the slip on the order page. Order numbers look like `NACES-00012`.
- **Stock is held** the moment an order is placed, so items can't be oversold; it is returned if the order is cancelled.
  A member can cancel their own order before paying.
- **Fin Sec flow**: confirm or reject the slip (with a reason the member sees) → mark ready for pickup / out for delivery
  → mark completed. Cash payments can be marked "paid in person". Paid orders that are cancelled need refunding outside the app.
- Prices are copied into each order, so changing a price later never changes past orders.
- Shop money is kept separate from dues and levies.

## Setting up the meeting server (once)

The video runs on LiveKit's free, open-source server on the same VPS, at `naces-meet.jobtins.com`.

```bash
# 1. Install the LiveKit server
curl -sSL https://get.livekit.io | bash

# 2. Make a key and secret (copy both — they go in two places)
echo "KEY: naces$(openssl rand -hex 6)"; echo "SECRET: $(openssl rand -hex 32)"

# 3. Config file
nano /etc/livekit.yaml
```
```yaml
port: 7880
rtc:
  tcp_port: 7881
  port_range_start: 50000
  port_range_end: 60000
  use_external_ip: true
keys:
  PASTE_KEY_HERE: PASTE_SECRET_HERE
logging:
  level: info
```
```bash
chmod 600 /etc/livekit.yaml

# 4. Run it as a service that starts on boot
cat > /etc/systemd/system/livekit.service <<'UNIT'
[Unit]
Description=LiveKit meeting server (NACES)
After=network.target
[Service]
ExecStart=/usr/local/bin/livekit-server --config /etc/livekit.yaml
Restart=always
RestartSec=3
LimitNOFILE=65536
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload && systemctl enable --now livekit && systemctl status livekit --no-pager

# 5. Firewall: video traffic (also open these in Hostinger's hPanel firewall if you use it)
ufw allow 7881/tcp && ufw allow 50000:60000/udp
```
Nginx site `/etc/nginx/sites-available/naces-meet` (then `ln -s` it into sites-enabled, `nginx -t && systemctl reload nginx`,
and `certbot --nginx -d naces-meet.jobtins.com`):
```nginx
server {
  listen 80;
  server_name naces-meet.jobtins.com;
  location / {
    proxy_pass http://127.0.0.1:7880;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 86400;
  }
}
```
Finally add to `/var/www/naces/.env` and `pm2 restart naces`:
```
LIVEKIT_URL=wss://naces-meet.jobtins.com
LIVEKIT_API_KEY=the key
LIVEKIT_API_SECRET=the secret
```
Check: `curl https://naces-meet.jobtins.com` prints `OK`.

## Deploying on the Hostinger VPS

```bash
# 1. Database
sudo -u postgres psql -c "CREATE USER naces WITH PASSWORD 'STRONG_PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE naces OWNER naces;"

# 2. Code
cd /var/www && git clone <your-repo> naces && cd naces
cp .env.example .env && nano .env          # DATABASE_URL, UPLOAD_DIR, admin login, bank details
sudo mkdir -p /var/www/naces-uploads && sudo chown $USER /var/www/naces-uploads
npm ci
npm run migrate
npm run seed:admin                          # creates the first admin from .env
NODE_OPTIONS=--max-old-space-size=2048 npm run build
pm2 start npm --name naces -- start         # listens on port 3020 (set PORT to change)
pm2 save
```

Nginx (then run certbot for HTTPS):
```nginx
server {
  server_name naces.yourdomain.com;
  client_max_body_size 25m;                 # library documents up to 20 MB
  location / {
    proxy_pass http://127.0.0.1:3020;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Back up both the database (`pg_dump naces`) and the `UPLOAD_DIR` folder — the slips are the evidence behind every confirmation.

Updating later: `git pull && npm ci && npm run migrate && npm run build && pm2 restart naces`.

## Roadmap

| Stage | Module |
|---|---|
| 1 ✅ | Members, verification, roles, finance (payment types, billing, slips, confirmation, balances) |
| 2 ✅ | Announcements & News — urgent/pinned posts, cover pictures, comments, unread badges, "seen by" counts |
| 3 ✅ | Elections — Electoral Committee, positions & contestants, secret ballot, eligibility per election, declared winners |
| 4 ✅ | Library — documents (constitution, minutes, reports, forms) and event photo albums |
| 5 ✅ | Meetings — self-hosted LiveKit: board/executive and general meetings, camera, mic, chat, screen share, raise hand, host controls, attendance |
| 6 ✅ | Shop — products with pictures, sizes and stock, cart, pay-by-slip orders, Fin Sec fulfilment |
| 7 | Savings scheme — fixed cycle, monthly contributions, everyone's savings unlock on the cycle end date, withdrawal requests approved by Fin Sec |
| 8 | Notifications (email/WhatsApp), profile & password reset, exports (PDF statements, Excel) |
