# TOGETHERLY ❤️

> *"Distance means so little when someone means so much."*

TOGETHERLY is a private, real-time virtual sanctuary built exclusively for two people in a long-distance relationship. Watch locally downloaded movies or YouTube together in sync, talk face-to-face over WebRTC video calls, hold hands across the miles, send floating hearts, chat with voice notes and GIFs, and celebrate virtual date nights.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Framer Motion, Lucide Icons, React Router
- **Backend:** Node.js, Express, Socket.IO, Multer, JWT + bcryptjs, Helmet
- **Real-time:** WebRTC (Live Video/Audio Calls + Ordered DataChannel Local Movie Streaming + `captureStream()` Instant Mode), Socket.IO signaling, STUN/TURN
- **Database:** PostgreSQL + Prisma ORM (with automatic embedded PostgreSQL fallback for local development when no external Postgres server is running)

---

## Quick Start (Local Development)

1. **Copy environment template:**
   ```bash
   cp .env.example .env
   ```
   > By default, if no external PostgreSQL server is listening on `DATABASE_URL` and `USE_EMBEDDED_POSTGRES=true`, the server boots a persistent local embedded PostgreSQL engine in `server/.pgdata` and pushes the Prisma schema automatically. For production or external Postgres, set `DATABASE_URL` and `USE_EMBEDDED_POSTGRES=false`.

2. **Install dependencies & generate Prisma Client:**
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   npm run db:generate
   ```

3. **Run development servers (Express/Socket.IO on `:4000` + Vite on `:5173`):**
   ```bash
   npm run dev
   ```

4. **Production build & start:**
   ```bash
   npm run build
   npm run start
   ```

---

## Local Movie Streaming & Bandwidth Notes

When watching a locally downloaded movie (`.mp4`, `.webm`, `.mov`) together:
- **P2P File Stream (WebRTC DataChannel):** Slices the file into 64 KB binary chunks with `bufferedAmount` flow-control backpressure (2 MB high-water mark / 512 KB low-water threshold). Once buffered on the partner's browser, both partners enjoy instant seeking, play/pause, and playback speed sync. Best for files up to ~500 MB–1 GB depending on available browser RAM.
- **Instant Stream Mode (`captureStream()` over WebRTC):** Captures live video/audio tracks from the host's `<video>` player and sends them directly as a WebRTC `MediaStream` with minimal memory footprint — ideal for multi-GB movies. Upload bandwidth (5–15 Mbps recommended for 1080p) affects guest stream quality.
- **Format caveats:** MP4 (H.264/AAC) and WebM (VP8/VP9) are universally supported; `.mov` files play where the browser/OS supports the internal codec (HEVC/H.265 MOV may fail in browsers without hardware/OS support).

---

## STUN / TURN & Optional Integrations

- **STUN/TURN:** Public Google STUN servers work out of the box on standard networks. For strict corporate/mobile carrier symmetric NATs, configure a TURN server (e.g., `coturn` or Metered/Twilio TURN) in `.env`:
  ```env
  TURN_URLS=turn:your-turn-domain.com:3478,turns:your-turn-domain.com:5349
  TURN_SHARED_SECRET=your-coturn-static-auth-secret
  # Or static credentials:
  # TURN_USERNAME=...
  # TURN_CREDENTIAL=...
  ```
  TURN credentials are served only to authenticated users via `/api/rtc/ice-config` (and when `TURN_SHARED_SECRET` is used, short-lived HMAC credentials are generated per session so the shared secret never reaches clients).
- **GIF Search:** Works out of the box with curated animated romantic stickers/GIF cards. Optionally set `TENOR_API_KEY` in `.env` for live Tenor GIF search.
- **Production Security:** Always serve over **HTTPS** in production so `getUserMedia` (camera/mic) works on all browsers and Socket.IO/JWT traffic is encrypted.
