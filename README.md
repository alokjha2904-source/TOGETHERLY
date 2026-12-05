# TOGETHERLY ❤️

> *"Distance means so little when someone means so much."*

TOGETHERLY is a private, real-time virtual sanctuary built exclusively for two people in a long-distance relationship. Watch locally downloaded movies or YouTube together in sync, talk face-to-face over WebRTC video calls, hold hands across the miles, send floating hearts, chat with voice notes and GIFs, and celebrate virtual date nights — served from a single unified full-stack application.

---

## Single-Service Architecture

TOGETHERLY runs as **one unified Node.js service** (`server/`) serving:
- React + Vite production frontend (`client/dist`) with SPA routing fallback
- REST API (`/api/*`) with JWT auth, bcrypt password hashing, rate limiting, and protected file downloads
- Socket.IO real-time room state, chat, romantic interactions, Date Night games, and Watch Together sync
- WebRTC signaling (`call` and `movie` channels) + dynamic STUN/TURN ICE configuration
- PostgreSQL + Prisma ORM with automatic migrations (`prisma migrate deploy`)

---

## Quick Start (Local Development)

1. **Copy environment template:**
   ```bash
   cp .env.example .env
   ```
   > In development (`NODE_ENV=development`), if no external PostgreSQL server is listening on `DATABASE_URL` and `USE_EMBEDDED_POSTGRES=true`, the server boots a persistent local embedded PostgreSQL engine in `server/.pgdata`.

2. **Install dependencies & build:**
   ```bash
   npm install
   npm run install:all
   npm run build
   ```

3. **Run development servers (Express/Socket.IO on `:4000` + Vite on `:5173`):**
   ```bash
   npm run dev
   ```

4. **Run end-to-end production verification suite:**
   ```bash
   npm run test:e2e
   ```

---

## Production Deployment on Railway (Single Service)

1. **Create a Railway Project** and connect this GitHub repository (`Root Directory`: `.`).
   - Railway reads [`railway.toml`](railway.toml) automatically:
     - **Build Command:** `npm run railway:build`
     - **Start Command:** `npm run start`
     - **Healthcheck Path:** `/api/health`
2. **Add PostgreSQL Service:**
   - In the same Railway project, click **+ New → Database → PostgreSQL**.
   - Reference `DATABASE_URL` in your TOGETHERLY web service (`DATABASE_URL=${{Postgres.DATABASE_URL}}`).
3. **Add Persistent Volume for Uploaded Media:**
   - Container disks reset on deploy. In your TOGETHERLY service settings, attach a **Railway Volume** mounted at `/data` and set `UPLOAD_DIR=/data/uploads`.
4. **Set Required Environment Variables:**
   ```env
   NODE_ENV=production
   JWT_SECRET=<generate a random 64-char hex secret, e.g. openssl rand -hex 32>
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   UPLOAD_DIR=/data/uploads
   AUTO_MIGRATE=true
   USE_EMBEDDED_POSTGRES=false
   ```
   - `CLIENT_ORIGIN` is optional in single-service mode because `RAILWAY_PUBLIC_DOMAIN` and same-origin requests are permitted automatically. If you attach a custom domain or split frontend origin, add it to `CLIENT_ORIGIN` (comma-separated).
5. **Configure TURN for Strict Networks (Recommended for Production WebRTC):**
   - Public Google STUN handles standard NATs, but restrictive mobile carrier CGNATs or corporate firewalls require a TURN server (e.g. Metered TURN, Twilio NTS, or self-hosted `coturn`):
     ```env
     STUN_URLS=stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302
     TURN_URLS=turn:your-turn-host:3478,turns:your-turn-host:5349
     TURN_SHARED_SECRET=<coturn-static-auth-secret>
     # Or static credentials:
     # TURN_USERNAME=...
     # TURN_CREDENTIAL=...
     ```
6. **Verify Deployment:**
   - Check `https://<your-railway-domain>/api/health` → expects HTTP `200` with `"status": "ok"`, `"database": "connected"`.
   - Open `https://<your-railway-domain>`, test Signup, Login, Room Creation, Invite Code Join from a second browser, Live Video Call, and Movie Sync.

---

## Local Movie Streaming & Bandwidth Notes

- **P2P File Stream (WebRTC DataChannel):** Slices selected `.mp4`, `.webm`, or browser-supported `.mov` files into 64 KB binary chunks with `bufferedAmount` backpressure (2 MB high-water / 512 KB low-water). Once buffered on the guest browser, both partners can scrub/seek, pause, and adjust playback speed in sync. Best for files under ~500 MB–1 GB depending on browser RAM.
- **Instant Stream Mode (`captureStream()` over WebRTC):** Captures live tracks from the host `<video>` element and streams directly via `RTCPeerConnection` with minimal memory footprint — ideal for multi-GB movies. Upload speed (5–15 Mbps for 1080p) governs stream clarity.
- **GIF Search:** Uses built-in animated romantic SVG cards by default and optionally supports `TENOR_API_KEY`.

---

## Mobile App (PWA + Android APK via Capacitor)

- **Installable PWA:** Serves [`manifest.webmanifest`](client/public/manifest.webmanifest), [`sw.js`](client/public/sw.js), safe-area inset support, mobile viewport lock, custom PNG icons, and an in-app install prompt banner.
- **Password Recovery (SMTP + Backup PIN):** Configure optional `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM` to email 6-digit OTPs, or use the built-in 6-digit Backup Recovery PIN (generated at signup or managed in Settings).
- **Bollywood Music Lounge & Games Hub:** Synchronized romantic Bollywood stations (plus optional `YOUTUBE_API_KEY` search), Love Flame daily couple streaks with Freeze Shields, multiplayer Couple UNO, Truth or Dare, Compatibility Quiz, Tic-Tac-Toe Glow, Draw & Guess, 1080×1920 Milestone Share Cards, and Polaroid Wall Collage PNG export.
- **Build Signed Android APK:**
  1. Set `VITE_API_BASE_URL=https://<your-railway-domain>` when building the client bundle:
     ```bash
     npm --prefix client run build
     npm --prefix client run cap:sync
     npm --prefix client run cap:android
     ```
  2. In Android Studio, verify Camera, Microphone (`RECORD_AUDIO`), and Media/Storage permissions in `AndroidManifest.xml`, then run **Build → Generate Signed Bundle / APK**.
