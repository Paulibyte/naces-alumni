# Association Portal

A members' portal any alumni association, old students' body, club, cooperative or professional group can run on its
own server: member registration and verification, dues and levies with slip confirmation, announcements, secret-ballot
elections, video meetings, an archive of documents and photos, a shop, a savings scheme and a transparent association
account. Built first for NACES (ND 2005 / HND 2008 sets, Federal Polytechnic Nekede) — and reusable by any group.

Next.js 15 + PostgreSQL + local file storage. Runs entirely on your own VPS — no Supabase or other cloud database.

## Make it your group's own (Admin → Settings)

Everything group-specific is a setting — no code changes or rebuilds:

| Section | What you can change |
|---|---|
| **Branding** | Name, short name (badge), tagline, logo (also the browser tab icon), main and accent colours (checked to stay readable) |
| **Members & registration** | What groups are called (Set, Class, Chapter, Branch…) and the list members pick from; a second field (Department, Course, Town…) and an ID-number field, each required, optional or hidden; hint text; a help contact on the login page. Rename a group for existing members with `Old name => New name`. |
| **Payment details** | Bank, account name and number shown to members; shop order-number prefix |
| **Modules** | Switch News, Elections, Meetings, Archive & Library, Shop, Savings or the Association account on/off. Members, dues and verification are always on. Data is kept when a module is off. |
| **Elections** | The standard list of positions added to each new election |

## Adding members and passwords (Administrator)

- **Members & verification → + Add members**: create a member yourself (approved straight away) or **import a list
  with each member's debts** from **Excel (.xlsx) or CSV**. Email is optional everywhere.
- The import reads sheets as associations keep them: title rows, a **NAMES** header, amount columns (AMOUNT I/II/III,
  debt, dues, levy, arrears), a **TOTAL** column (used as a check), a **CREDIT** column (paid ahead), the TOTAL CASH row,
  and a second list further down with its own header. It previews everything first (nothing saved), reads the
  "as of" date from the title, lets you name each amount column and pick its payment type (*Arrears brought forward*),
  and matches members already on the portal by email, phone or name. Re-importing never doubles a balance.
- Imported debts become charges dated to the as-of date; opening credit is recorded with method *opening_balance*
  and is **not** counted as income in the association account.
- Members log in with **email, phone or full name** (any word order/case). Failed logins are throttled
  (8 per login / 40 per IP per 15 minutes). Admin-added members must choose a password and then **complete their
  profile** (phone, set, optional email). *Profile not completed* filter on the Approved tab shows who hasn't yet.
- v1.4 adds migration `011_member_import_balances.sql` and the `exceljs` package — run `npm install` and `npm run migrate`.
- A password like `t8vM-H2rf-Hep` is generated for each and shown **once**, with **Copy message** and **Send on WhatsApp**
  buttons; CSV imports offer **Download logins (CSV)**. Passwords are stored only as secure hashes.
- **Reset password** (Approved tab) makes a new password for a member who forgot theirs and signs them out everywhere.
- Anyone given a generated password must choose their own at first login before using the app.
  Everyone can change their password from **Change password** at the bottom of the menu.
- Administrator locked out? On the server: `npm run reset-password -- admin@example.com` prints a temporary password.

## Members directory (v1.5)

- **Members** (menu): every approved member with photo (or initials), set, occupation and town; search by name, job or town,
  filter by set or "With photos". Each member has a profile page with biography, details and up to 6 captioned photos.
- **Members → Add my photo & bio** (`/members/edit`): profile photo (re-encoded, EXIF/GPS removed, 320px thumbnail),
  occupation, location, biography (3,000 chars), and privacy switches — phone/email hidden unless the member shows them,
  and a switch to leave the directory entirely. The dashboard reminds members who have no photo or biography.
- **Member spotlight**: the PRO/Admin features a member (note + optional end date) on every dashboard and the top of the
  directory; PRO/Admin can remove unsuitable photos/biographies (audit-logged).
- Photos are only served to signed-in members. The directory can be switched off in Settings → Modules.
- v1.5 adds migration `012_member_directory.sql` — run `npm run migrate` after pulling (no new packages).

## Executives page (v1.6)

- **Executives** (menu): current officers grouped by body (Executive Council first, then e.g. Board of Trustees),
  with photo, position, set, term, and call/WhatsApp/email buttons; the President's message on top; **Past executives** by term.
  Each officer has a profile page (`/executives/[id]`) with position, term, message, biography, details and photos —
  shown even if the officer hid themselves from the members directory.
- **Manage executives** (Admin, Secretary): add/edit officers (position suggestions, group, term dates, message,
  show-contact switch), automatic office ordering with ↑/↓, End term / Make current again, delete, and
  **Fill from election results** (winners of a declared election replace the previous holders; ties skipped).
- Display only — portal permissions still come from roles. Directory profiles show "★ office" badges.
- v1.6.1: "Add/Change photo" button on your own profile, "My photo & bio" in the menu, and Admin/PRO/Secretary can
  upload a photo and write the biography for any member or executive (audit-logged). No migration.
- v1.6 adds migration `013_executives.sql` — run `npm run migrate` after pulling (no new packages).

## Install as an app (PWA)

Members can install the portal on their phone or computer like a normal app — no app store needed:
- **Android / Chrome / Edge**: a banner offers **Install**; one tap adds it to the home screen.
- **iPhone / iPad**: the banner shows how: Share → **Add to Home Screen** (Apple doesn't allow an install button).
- "Not now" is remembered for 14 days; members can always use **📲 Install app** at the bottom of the menu.
- The app name, icon and colour come from **Settings**, so each group's installed app carries its own branding.
- Offline it shows a friendly "You're offline" screen. For privacy, pages with members' data (balances, payments,
  votes) are never stored on the device — only the app's code and the offline page.
- Requires the site to be on **HTTPS** (e.g. after certbot).

## Setting up for a new group (on the same VPS or another)

Each group gets its **own copy**: its own database, upload folder, port and address. Nothing is shared between groups.

```bash
# 1. Database (choose names for this group, e.g. "uosa")
sudo -u postgres psql -c "CREATE USER uosa WITH PASSWORD 'STRONG_PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE uosa OWNER uosa;"

# 2. Code
cd /var/www && git clone https://github.com/Paulibyte/naces-alumni.git uosa && cd uosa
cp .env.example .env && nano .env      # DATABASE_URL, UPLOAD_DIR=/var/www/uosa-uploads, ADMIN_EMAIL/PASSWORD
mkdir -p /var/www/uosa-uploads
npm ci && npm run migrate && npm run seed:admin
NODE_OPTIONS=--max-old-space-size=2048 npm run build

# 3. Run on a free port (check with: ss -ltnp | grep 3030)
pm2 start node_modules/.bin/next --name uosa -- start -p 3030 && pm2 save
```
Then point a subdomain at the server, add an Nginx site for it (as below, with its port) and run certbot.
Log in with the admin email/password from `.env` and open **Settings** to brand it. One self-hosted meeting server
(LiveKit) can serve every group on the VPS — give each `.env` the same `LIVEKIT_*` values.

Updating every group later: in each folder, `git pull && npm ci && npm run migrate && npm run build && pm2 restart <name>`.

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
- Members can **like** posts, give a **1–5 star rating with an optional review** (one per member, editable),
  **comment**, **reply** to comments (threaded one level), like comments, and edit or delete their own
- The PRO/Admin can remove any comment or review (review removals are audit-logged), and can switch ratings off per post
- *Manage posts* shows how many members have opened each post (e.g. "34 of 52"), plus likes, comments and average rating
- v1.3 adds migration `010_post_feedback.sql` — run `npm run migrate` after pulling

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
- Camera and microphone only work over **HTTPS**, so the app must be on its own HTTPS address (e.g. portal.example.com).
  See *Setting up the meeting server* below.

## Stage 6 — Shop

- The **Financial Secretary** and **Administrator** manage the shop (*Shop orders* in the Finance menu).
- **Products**: name, category, price, up to 6 pictures (resized automatically), optional choices such as
  sizes ("S, M, L, XL"), and stock — or leave stock blank for made-to-order items. Hide a product to take it off the shop.
- **Members**: browse, pick a size and quantity, add to cart, check out (pick up or delivery), then pay by bank
  transfer and upload the slip on the order page. Order numbers look like `ORD-00012` (prefix set in Settings).
- **Stock is held** the moment an order is placed, so items can't be oversold; it is returned if the order is cancelled.
  A member can cancel their own order before paying.
- **Fin Sec flow**: confirm or reject the slip (with a reason the member sees) → mark ready for pickup / out for delivery
  → mark completed. Cash payments can be marked "paid in person". Paid orders that are cancelled need refunding outside the app.
- Prices are copied into each order, so changing a price later never changes past orders.
- Shop money is kept separate from dues and levies.

## Stage 7 — Association account & Savings

**Association account (every member can see it)**
- Balance in the account, split into **Association funds** and **Members' savings held** (savings can't be spent).
- Worked out from everything the app records: opening balance + confirmed dues/levies/donations + paid shop orders
  + confirmed savings + other income − paid withdrawals − savings paid out. Monthly in/out table for the last 12 months.
- **Withdrawals** — every one listed with date, purpose, who was paid, amount, **who requested it and who authorised it**,
  and the receipt/transfer proof.
- Flow: **Treasurer / Fin Sec requests** → **President / Administrator authorises** (never the same person who requested;
  can't authorise more than association funds) → Treasurer marks it **paid** with the bank reference and receipt.
  Rejections need a reason. Everything is in the audit log.
- **Bank statement check**: the Treasurer records the closing balance from each statement. Members see whether the bank
  and the app agree, or the difference and its explanation. The statement copy itself is executives-only.
- **Linking the bank account directly** is possible through an open-banking provider such as Mono (paid service,
  business sign-up required). The statement check is the free alternative; ask if you want the direct link added later.
- New roles: **Treasurer** and **President**.

**Savings scheme**
- Treasurer / Fin Sec opens a cycle: first and last contribution months, payout date, and either a fixed monthly amount
  or "members choose" with a minimum. Late joiners: catch up missed months / save from joining / not allowed.
- Members join, pay by bank transfer and upload slips. Their page shows saved so far, how far behind they are,
  target at payout, and the payout date. Cash can be recorded in person.
- On the payout date everyone is paid exactly what they saved (confirmed payments); pending slips must be resolved first.

**Archive & Library**: minutes of meetings, the constitution and photos of past outings live in *Archive & Library* (Stage 4).

## Setting up the meeting server (once)

The video runs on LiveKit's free, open-source server on the same VPS, at e.g. `meet.example.com` (NACES uses `naces-meet.jobtins.com`).

```bash
# 1. Install the LiveKit server
curl -sSL https://get.livekit.io | bash

# 2. Make a key and secret (copy both — they go in two places)
echo "KEY: key$(openssl rand -hex 6)"; echo "SECRET: $(openssl rand -hex 32)"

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
Description=LiveKit meeting server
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
Nginx site `/etc/nginx/sites-available/meet` (then `ln -s` it into sites-enabled, `nginx -t && systemctl reload nginx`,
and `certbot --nginx -d meet.example.com`):
```nginx
server {
  listen 80;
  server_name meet.example.com;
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
Finally add to the app's `.env` and restart it with PM2:
```
LIVEKIT_URL=wss://meet.example.com
LIVEKIT_API_KEY=the key
LIVEKIT_API_SECRET=the secret
```
Check: `curl https://meet.example.com` prints `OK`.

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
| 7 ✅ | Association account (balance visible to all, withdrawals with purpose & authoriser, bank statement checks) + Savings scheme |
| 8 | Notifications (email/WhatsApp), profile & password reset, exports (PDF statements, Excel) |
