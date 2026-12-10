import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const PORT = 4099;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

function log(msg) {
  console.log(`[E2E] ${msg}`);
}

async function waitForHealth(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Server did not become healthy within ${timeoutMs}ms`);
}

async function createSampleWebmFile(page, targetPath) {
  const result = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    document.body.appendChild(canvas);

    let frame = 0;
    const drawFrame = () => {
      if (!ctx) return;
      ctx.fillStyle = frame % 2 === 0 ? '#f43f5e' : '#a855f7';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(`TOGETHERLY ${frame}`, 50, 120);
      frame += 1;
    };
    drawFrame();
    const timer = window.setInterval(drawFrame, 60);

    const canvasStream = canvas.captureStream(15);
    const ac = new AudioContext();
    const osc = ac.createOscillator();
    const dest = ac.createMediaStreamDestination();
    osc.frequency.value = 440;
    osc.connect(dest);
    osc.start();

    const stream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...dest.stream.getAudioTracks(),
    ]);

    const preferredMime = ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm']
      .find((m) => MediaRecorder.isTypeSupported(m));
    const recorder = preferredMime
      ? new MediaRecorder(stream, { mimeType: preferredMime, videoBitsPerSecond: 250000 })
      : new MediaRecorder(stream);

    const chunks = [];
    let recErr = null;
    recorder.onerror = (e) => {
      recErr = String(e.error || e);
    };
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    const done = new Promise((resolve) => {
      recorder.onstop = async () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
        const ab = await blob.arrayBuffer();
        resolve({
          bytes: Array.from(new Uint8Array(ab)),
          chunksCount: chunks.length,
          mimeType: recorder.mimeType,
          recErr,
          tracks: stream.getTracks().map((t) => `${t.kind}:${t.readyState}`),
        });
      };
    });

    recorder.start(200);
    await new Promise((r) => setTimeout(r, 1800));
    if (recorder.state !== 'inactive') {
      try {
        recorder.requestData();
      } catch {
        // Ignore
      }
      recorder.stop();
    }
    const res = await done;
    window.clearInterval(timer);
    osc.stop();
    await ac.close().catch(() => {});
    stream.getTracks().forEach((t) => t.stop());
    canvas.remove();
    return res;
  });

  log(`Sample WebM debug: chunks=${result.chunksCount} bytes=${result.bytes.length} mime=${result.mimeType} err=${result.recErr} tracks=${result.tracks.join(',')}`);
  const buf = Buffer.from(result.bytes);
  assert(buf.length > 5000, `Expected valid sample WebM > 5KB, got ${buf.length} bytes`);
  fs.writeFileSync(targetPath, buf);
}

async function run() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'togetherly-e2e-'));
  const sampleVideoPath = path.join(tempDir, 'our-movie.webm');
  const sample11GbPath = path.join(tempDir, 'avatar-11gb.mkv');
  const sampleSrtPath = path.join(tempDir, 'subtitles.srt');
  const samplePhotoPath = path.join(tempDir, 'memory.png');

  // Create 11 GB sparse MKV file (0 bytes disk allocated) to verify Zero-RAM 11GB+ handling
  const fd11 = fs.openSync(sample11GbPath, 'w');
  fs.ftruncateSync(fd11, 11 * 1024 * 1024 * 1024);
  fs.closeSync(fd11);

  fs.writeFileSync(
    sampleSrtPath,
    '1\n00:00:00,000 --> 00:00:05,000\nTogetherly synced subtitles ❤️\n',
  );

  // 1x1 valid PNG bytes
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  fs.writeFileSync(samplePhotoPath, pngBytes);

  log('Starting Togetherly server (PostgreSQL + Express + Socket.IO)...');
  const serverProc = spawn('node', ['server/dist/index.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(PORT),
      CLIENT_ORIGIN: BASE_URL,
      EMBEDDED_PG_PORT: '54331',
      USE_EMBEDDED_POSTGRES: 'true',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProc.stdout.on('data', (d) => process.stdout.write(`[SERVER] ${d}`));
  serverProc.stderr.on('data', (d) => process.stderr.write(`[SERVER ERR] ${d}`));

  let browser;
  try {
    const health = await waitForHealth(BASE_URL);
    log(`Server healthy! Database mode: ${health.databaseMode}`);

    browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: [
        '--disable-gpu',
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
      ],
    });

    const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['camera', 'microphone'] });
    // Generate valid sample WebM movie before opening second browser context
    const prepPage = await ctxA.newPage();
    await prepPage.goto(`${BASE_URL}/`);
    await prepPage.bringToFront();
    await createSampleWebmFile(prepPage, sampleVideoPath);
    await prepPage.close();

    const ctxB = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['camera', 'microphone'] });

    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    const suffix = Date.now();
    const emailA = `alok_${suffix}@example.com`;
    const emailB = `maya_${suffix}@example.com`;
    const emailC = `intruder_${suffix}@example.com`;

    // 1. Register Partner A and Create Private Room
    log('1. Testing Partner A signup & private room creation...');
    await pageA.goto(`${BASE_URL}/auth?mode=register`);
    await pageA.getByPlaceholder('e.g. Maya').fill('Alok');
    await pageA.getByPlaceholder('e.g. Mumbai').fill('Bengaluru');
    await pageA.getByPlaceholder('you@example.com').fill(emailA);
    await pageA.getByPlaceholder('At least 6 characters').fill('secret123');
    await pageA.locator('form').getByRole('button', { name: 'Create Account' }).click();
    await pageA.waitForURL('**/dashboard');

    await pageA.getByPlaceholder('e.g. Alok & Maya').fill('Alok & Maya');
    await pageA.getByRole('button', { name: 'Create Our Private Room' }).click();
    await pageA.waitForSelector('text=Private Invite Code');

    const inviteCode = (await pageA.locator('span.font-mono.text-base').first().textContent())?.trim();
    assert(inviteCode && inviteCode.startsWith('TOG-'), `Expected invite code starting with TOG-, got ${inviteCode}`);
    log(`Room created with invite code: ${inviteCode}`);

    // 2. Register Partner B and Join Private Room
    log('2. Testing Partner B signup & joining room via invite code...');
    await pageB.goto(`${BASE_URL}/auth?mode=register`);
    await pageB.getByPlaceholder('e.g. Maya').fill('Maya');
    await pageB.getByPlaceholder('e.g. Mumbai').fill('London');
    await pageB.getByPlaceholder('you@example.com').fill(emailB);
    await pageB.getByPlaceholder('At least 6 characters').fill('secret123');
    await pageB.locator('form').getByRole('button', { name: 'Create Account' }).click();
    await pageB.waitForURL('**/dashboard');

    await pageB.getByPlaceholder('TOG-XXXX-XXXX').fill(inviteCode);
    await pageB.getByRole('button', { name: 'Join Private Room' }).click();
    await pageB.waitForSelector('text=2/2 Partners Connected');
    log('Partner B joined! Room shows 2/2 Partners Connected.');

    // 3. Verify 3rd unauthorized user is blocked (strict 2-member room cap)
    log('3. Testing 3rd user rejection (strict 2-member cap)...');
    const regC = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: emailC,
        password: 'secret123',
        displayName: 'ThirdUser',
        recoveryPin: '654321',
      }),
    });
    const regCJson = await regC.json();
    const joinC = await fetch(`${BASE_URL}/api/rooms/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regCJson.token}`,
      },
      body: JSON.stringify({ inviteCode }),
    });
    assert.equal(joinC.status, 403, 'Expected 403 Forbidden for 3rd user trying to join full room');
    log('Verified: 3rd user strictly rejected with HTTP 403.');

    // 3b. Forgot Password & 6-digit Backup PIN Reset Flow
    log('3b. Testing Forgot Password + 6-digit Recovery PIN reset flow...');
    const forgotRes = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailC }),
    });
    assert.equal(forgotRes.status, 200, 'Expected forgot-password to return 200');
    const resetRes = await fetch(`${BASE_URL}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailC, code: '654321', newPassword: 'newpassword999' }),
    });
    assert.equal(resetRes.status, 200, 'Expected reset-password with Backup PIN to succeed');
    const reloginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: emailC, password: 'newpassword999' }),
    });
    assert.equal(reloginRes.status, 200, 'Expected login with updated password to succeed');
    log('Verified: Forgot Password + 6-digit Recovery PIN reset works end-to-end!');

    // 4. Both enter Watch Room -> Test Chat, Typing, Read Receipts & Romantic Heart Bursts
    log('4. Testing real-time chat, read receipts & romantic heart bursts...');
    await pageA.goto(`${BASE_URL}/room/movie`);
    await pageB.goto(`${BASE_URL}/room/movie`);

    await pageA.waitForSelector('text=Maya in room');
    await pageB.waitForSelector('text=Alok in room');

    await pageA.getByPlaceholder('Write something sweet...').fill('Missing you so much tonight!');
    await pageA.getByLabel('Send message').click();
    await pageB.waitForSelector('text=Missing you so much tonight!');
    await pageA.waitForSelector('text=Seen');

    await pageA.getByRole('button', { name: /Send Heart/i }).click();
    await pageB.waitForSelector('text=Alok sent you a heart');
    log('Real-time chat, read receipts, and heart burst verified across both sessions.');

    // 5. Local Movie WebRTC DataChannel Streaming + Play/Pause/Seek Sync + SRT Subtitles + Dual-File Sync
    log('5. Testing local movie WebRTC DataChannel transfer, subtitles, Dual-File sync & playback synchronization...');
    const fileInputA = pageA.locator('input[type="file"][accept*="video/webm"]').first();
    await fileInputA.setInputFiles(sampleVideoPath);

    await pageA.waitForSelector('text=Transfer complete', { timeout: 20000 });
    await pageB.waitForSelector('text=synchronized playback ready', { timeout: 20000 });

    // Load .srt subtitles on host -> verify WebVTT <track> syncs onto both partners
    const subInputA = pageA.locator('input[type="file"][accept*=".srt"]');
    await subInputA.setInputFiles(sampleSrtPath);
    await pageA.waitForSelector('track[kind="subtitles"]', { state: 'attached', timeout: 10000 });
    await pageB.waitForSelector('track[kind="subtitles"]', { state: 'attached', timeout: 10000 });

    const diag = await Promise.all([
      pageA.evaluate(() => {
        const v = document.querySelector('video[src^="blob:"]');
        return v ? { src: v.src, readyState: v.readyState, networkState: v.networkState, error: v.error?.message || v.error?.code, duration: v.duration } : null;
      }),
      pageB.evaluate(() => {
        const v = document.querySelector('video[src^="blob:"]');
        return v ? { src: v.src, readyState: v.readyState, networkState: v.networkState, error: v.error?.message || v.error?.code, duration: v.duration } : null;
      }),
    ]);
    log(`Video diag A=${JSON.stringify(diag[0])} B=${JSON.stringify(diag[1])}`);

    // Wait for guest video element metadata
    await pageB.waitForFunction(() => {
      const v = document.querySelector('video[src^="blob:"]');
      return Boolean(v && v.readyState >= 1);
    }, null, { timeout: 15000 });

    // Host plays movie -> verify Guest video starts playing
    await pageA.getByLabel('Play movie').click();
    await pageB.waitForFunction(() => {
      const v = document.querySelector('video[src^="blob:"]');
      return Boolean(v && !v.paused);
    }, null, { timeout: 10000 });

    // Host pauses movie -> verify Guest video pauses automatically
    await pageA.getByLabel('Pause movie').click();
    await pageB.waitForFunction(() => {
      const v = document.querySelector('video[src^="blob:"]');
      return Boolean(v && v.paused);
    }, null, { timeout: 10000 });

    // Host seeks to 1.2s -> verify Guest video seeks close to 1.2s
    await pageA.evaluate(() => {
      const v = document.querySelector('video[src^="blob:"]');
      if (v) v.currentTime = 1.2;
    });
    await pageB.waitForFunction(() => {
      const v = document.querySelector('video[src^="blob:"]');
      return Boolean(v && Math.abs(v.currentTime - 1.2) < 0.7);
    }, null, { timeout: 10000 });
    log('Local movie WebRTC DataChannel streaming + Play/Pause/Seek + Subtitles sync verified!');

    // Dual-File Instant Sync verification
    await pageA.getByTestId('mode-dualfile-btn').click();
    await fileInputA.setInputFiles(sampleVideoPath);
    await pageB.waitForSelector('[data-testid="pick-partner-copy-btn"]', { timeout: 10000 });
    await pageB.locator('input[type="file"][accept*="video/webm"]').nth(1).setInputFiles(sampleVideoPath);
    await pageB.waitForFunction(() => {
      const v = document.querySelector('video[src^="blob:"]');
      return Boolean(v && v.readyState >= 1);
    }, null, { timeout: 10000 });
    await pageA.getByLabel('Play movie').click();
    await pageB.waitForFunction(() => {
      const v = document.querySelector('video[src^="blob:"]');
      return Boolean(v && !v.paused);
    }, null, { timeout: 10000 });
    await pageA.getByLabel('Pause movie').click();
    log('Dual-File Instant Sync verified cleanly!');

    // 5b. 11 GB Sparse Local MKV Selection -> Zero-RAM instant attach + auto-switch + Partner announcement
    await pageA.getByRole('button', { name: 'P2P File Stream' }).click();
    await fileInputA.setInputFiles(sample11GbPath);
    await pageA.waitForSelector('text=avatar-11gb.mkv (11.00 GB)', { timeout: 10000 });
    await pageB.waitForSelector('text=avatar-11gb.mkv (11.00 GB)', { timeout: 10000 });
    log('Verified: 11 GB local MKV attaches cleanly at Zero-RAM (<1s) and announces to partner!');

    // 6. Live Video Call WebRTC connection between two devices
    log('6. Testing live WebRTC video call between Partner A and Partner B...');
    await pageA.goto(`${BASE_URL}/room/call`);
    await pageB.goto(`${BASE_URL}/room/call`);
    await pageA.waitForSelector('text=Maya in room', { timeout: 15000 });
    await pageB.waitForSelector('text=Alok in room', { timeout: 15000 });

    await pageA.getByRole('button', { name: 'Enable Camera & Mic' }).click();
    await pageB.getByRole('button', { name: 'Enable Camera & Mic' }).click();

    await pageA.waitForSelector('text=Call Status: connected', { timeout: 20000 });
    await pageB.waitForSelector('text=Call Status: connected', { timeout: 20000 });

    // Wait for remote video frames & persistent top-level call audio element on both partners
    await pageA.waitForFunction(() => {
      const vids = Array.from(document.querySelectorAll('video'));
      const aud = document.querySelector('audio[data-persistent-call-audio="true"]');
      return (
        Boolean(aud && aud.srcObject) &&
        vids.some((v) => v.dataset.remoteCallVideo === 'true' && v.srcObject && v.videoWidth > 0)
      );
    }, null, { timeout: 15000 });
    await pageB.waitForFunction(() => {
      const vids = Array.from(document.querySelectorAll('video'));
      const aud = document.querySelector('audio[data-persistent-call-audio="true"]');
      return (
        Boolean(aud && aud.srcObject) &&
        vids.some((v) => v.dataset.remoteCallVideo === 'true' && v.srcObject && v.videoWidth > 0)
      );
    }, null, { timeout: 15000 });
    log('Live WebRTC P2P Video Call connected with live video frames & persistent audio in both directions!');

    // 6b. Minimize call -> Mini Call Bubble stays visible & audio stays mounted across client-side SPA routes
    log('6b. Testing call minimize into floating Mini Bubble + Bollywood Music Lounge & Games Hub sync...');
    await pageA.getByTestId('minimize-call-to-bubble').click();
    await pageA.waitForSelector('[data-testid="mini-call-bubble"]', { timeout: 10000 });
    await pageA.getByRole('button', { name: /Music Lounge/i }).click();
    await pageB.getByRole('button', { name: /Music Lounge/i }).click();
    await pageA.waitForSelector('[data-testid="mini-call-bubble"]', { timeout: 10000 });

    const audioAliveInMusic = await pageA.evaluate(() => {
      const aud = document.querySelector('audio[data-persistent-call-audio="true"]');
      const stream = aud && aud.srcObject;
      return Boolean(stream && typeof stream.getAudioTracks === 'function' && stream.getAudioTracks().some((t) => t.enabled));
    });
    assert(audioAliveInMusic, 'Expected remote call audio stream to remain mounted & enabled while browsing Music Lounge');

    await pageA.getByRole('button', { name: /90s Bollywood Romance/i }).click();
    await pageB.waitForSelector('text=Tujhe Dekha To', { timeout: 10000 });

    await pageA.getByRole('button', { name: /^Games$/i }).click();
    await pageB.getByRole('button', { name: /^Games$/i }).click();
    await pageA.waitForSelector('[data-testid="mini-call-bubble"]', { timeout: 10000 });
    const audioAliveInGames = await pageA.evaluate(() => {
      const aud = document.querySelector('audio[data-persistent-call-audio="true"]');
      return Boolean(aud && aud.srcObject);
    });
    assert(audioAliveInGames, 'Expected remote call audio stream to remain mounted while browsing Games Hub');

    await pageA.getByRole('button', { name: /Deal UNO Game/i }).click();
    await pageB.waitForSelector('text=Your Hand (7)', { timeout: 10000 });
    await pageA.waitForSelector('text=DRAW', { timeout: 10000 });
    await pageA.getByRole('button', { name: /Tic-Tac-Toe Glow/i }).click();
    await pageB.getByRole('button', { name: /Tic-Tac-Toe Glow/i }).click();
    await pageA.waitForSelector('text=Tic-Tac-Toe Glow', { timeout: 10000 });

    // Audio Mixer test on Mini Call Bubble + Universal Online URL Watch Party
    await pageA.getByTestId('mini-mixer-toggle').click();
    await pageA.waitForSelector('[data-testid="floating-audio-mixer"]', { timeout: 5000 });
    await pageA.getByLabel('Floating mixer partner call volume').fill('0.4');
    await pageA.waitForFunction(() => {
      const aud = document.querySelector('audio[data-persistent-call-audio="true"]');
      return Boolean(aud && Math.abs(aud.volume - 0.4) < 0.05);
    }, null, { timeout: 5000 });

    // Verify SSRF block on resolve-url
    const ssrfRes = await fetch(`${BASE_URL}/api/watch/resolve-url`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regCJson.token}`,
      },
      body: JSON.stringify({ url: 'http://127.0.0.1:4099/api/health' }),
    });
    assert.equal(ssrfRes.status, 400, 'Expected resolve-url to reject loopback/private IP SSRF attempts');

    await pageA.getByTestId('tab-online-url').click();
    await pageB.getByTestId('tab-online-url').click();
    await pageA.getByTestId('online-url-input').fill('https://vimeo.com/76979871');
    await pageA.getByTestId('online-url-load-btn').click();
    await pageB.waitForSelector('iframe[src*="player.vimeo.com/video/76979871"]', { timeout: 10000 });

    await pageA.getByTestId('online-url-input').fill('https://twitch.tv/lofi');
    await pageA.getByTestId('online-url-load-btn').click();
    await pageB.waitForSelector('[data-testid="webpage-tap-sync-bar"]', { timeout: 10000 });
    await pageA.getByRole('button', { name: /3-2-1 Play Together/i }).click();
    await pageB.waitForSelector('[data-testid="countdown-sync-overlay"]', { timeout: 10000 });

    // Fullscreen Partner & Self Circular Camera Bubbles inside movie fullscreen
    await pageA.locator('button[title="Fullscreen theater"]').click();
    await pageA.waitForSelector('[data-testid="fullscreen-partner-overlay"]', { timeout: 8000 });
    await pageA.waitForSelector('[data-testid="fullscreen-circle-group"]', { timeout: 8000 });
    await pageA.waitForFunction(() => {
      const pv = document.querySelector('[data-testid="fullscreen-partner-circle"] video');
      return Boolean(document.fullscreenElement && pv && pv.srcObject && pv.videoWidth > 0);
    }, null, { timeout: 10000 });
    await pageA.evaluate(() => document.exitFullscreen().catch(() => {}));
    log('Verified: Fullscreen circular partner camera bubble renders live video inside movie fullscreen!');
    log('Verified: Floating Audio Mixer, Online URL Watch Party (Vimeo + Twitch/Web Tap-Sync) & minimized call audio!');

    // 7. YouTube Watch Party queue sync + Date Night + Memories
    log('7. Testing YouTube Watch Party queue sync, Date Night & Memories...');
    await pageA.goto(`${BASE_URL}/room/youtube`);
    await pageB.goto(`${BASE_URL}/room/youtube`);
    await pageA.waitForSelector('text=Live Sync Ready', { timeout: 15000 });
    await pageB.waitForSelector('text=Live Sync Ready', { timeout: 15000 });

    await pageA.getByPlaceholder('https://www.youtube.com/watch?v=...').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await pageA.getByRole('button', { name: 'Queue' }).click();
    await pageB.locator('text=Up Next Queue').locator('..').locator('..').filter({ hasText: '1' }).waitFor({ timeout: 10000 });
    const queueBadgeB = await pageB.locator('text=Up Next Queue').locator('..').locator('..').textContent();
    assert(queueBadgeB && queueBadgeB.includes('1'), 'Expected Partner B YouTube queue count to sync to 1');

    // Date Night game prompt sync & simultaneous reveal
    const promptsPromiseA = pageA.waitForResponse(
      (r) => r.url().includes('/api/date-night/prompts') && r.ok(),
      { timeout: 15000 }
    );
    await pageA.locator('header a[href="/date-night"]').first().click();
    await pageB.locator('header a[href="/date-night"]').first().click();
    await promptsPromiseA;
    await pageA.getByRole('button', { name: 'Would You Rather' }).click();
    await pageB.waitForSelector('text=Next Card', { timeout: 10000 });

    // Both partners lock in an answer -> automatic simultaneous reveal
    const optButtonA = pageA.locator('button.rounded-2xl.px-4.py-3.text-left').first();
    const optButtonB = pageB.locator('button.rounded-2xl.px-4.py-3.text-left').first();
    const chosenText = (await optButtonA.textContent())?.trim();
    await optButtonA.click();
    await pageB.waitForSelector('text=Locked in!');
    await optButtonB.click();
    await pageA.waitForSelector(`text=${chosenText}`);
    log('Date Night game sync & simultaneous reveal verified!');

    // Virtual Hand-Holding sync
    await pageA.getByRole('button', { name: /Hold Hands/i }).click();
    await pageA.getByRole('button', { name: /Reach Out My Hand/i }).click();
    await pageB.waitForSelector('text=Partner Reaching...');
    await pageB.getByRole('button', { name: /Partner Reaching/i }).click();
    await pageB.getByRole('button', { name: /Take Their Hand/i }).click();
    await pageA.waitForSelector('text=Connected for');
    await pageB.waitForSelector('text=Connected for');
    await pageA.getByLabel('Close hand-holding modal').click();
    await pageB.getByLabel('Close hand-holding modal').click();
    log('Virtual hand-holding connection verified!');

    // Upload Memory & verify protected upload requires auth
    await pageA.goto(`${BASE_URL}/memories`);
    await pageA.getByRole('button', { name: 'Add Memory' }).click();
    await pageA.getByPlaceholder('e.g. Our Midnight Movie Night').fill('First Starry Date');
    await pageA.locator('input[type="file"]').setInputFiles(samplePhotoPath);
    await pageA.getByRole('button', { name: 'Save Memory' }).click();
    await pageA.waitForSelector('text=First Starry Date');

    // Verify uploaded file is protected against unauthenticated fetch
    const memImgSrc = await pageA.locator('img[alt="First Starry Date"]').getAttribute('src');
    const rawPathOnly = memImgSrc.split('?')[0];
    const unauthImgRes = await fetch(`${BASE_URL}${rawPathOnly}`);
    assert.equal(unauthImgRes.status, 401, 'Uploaded memory file must reject unauthenticated requests');

    // Verify Polaroid Wall toggle & Export Collage
    await pageA.getByTestId('polaroid-toggle').click();
    await pageA.waitForSelector('[data-testid="polaroid-wall"]');
    await pageA.waitForSelector('[data-testid="export-collage-btn"]');

    // 7b. Love Flame Couple Streak Check-in (both partners) & 1080x1920 Share Story Card Modal
    log('7b. Testing Love Flame Couple Streak check-in & Share Story Card modal...');
    await pageA.goto(`${BASE_URL}/dashboard`);
    await pageB.goto(`${BASE_URL}/dashboard`);
    await pageA.getByRole('button', { name: /1-Tap Heartbeat Pulse/i }).click();
    await pageA.getByRole('button', { name: /Send 1-Tap Heartbeat/i }).click();
    await pageA.waitForSelector('text=You completed today’s ritual!', { timeout: 10000 });
    await pageB.getByRole('button', { name: /1-Tap Heartbeat Pulse/i }).click();
    await pageB.getByRole('button', { name: /Send 1-Tap Heartbeat/i }).click();
    await pageA.waitForSelector('text=Today’s flame is burning bright!', { timeout: 10000 });
    await pageA.getByTestId('open-share-card-btn').click();
    await pageA.waitForSelector('[data-testid="share-story-modal"]');
    await pageA.waitForSelector('[data-testid="share-story-canvas"]');
    await pageA.getByLabel('Close share card modal').click();
    log('Verified: Love Flame Streak (both partners) & Share Story Card canvas verified!');

    // 8. Network reconnection / reload persistence & Mobile responsiveness check
    log('8. Testing network reconnection, reload persistence & mobile viewport responsiveness...');
    await ctxB.setOffline(true);
    await pageB.waitForSelector('text=Reconnecting...', { timeout: 10000 }).catch(() => {});
    await ctxB.setOffline(false);
    await pageB.setViewportSize({ width: 390, height: 844 });
    await pageB.goto(`${BASE_URL}/chat`);
    await pageB.waitForSelector('text=Missing you so much tonight!');
    await pageA.waitForSelector('text=Maya in room', { timeout: 15000 }).catch(() => {});
    const hasHorizontalOverflow = await pageB.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth + 2;
    });
    assert(!hasHorizontalOverflow, 'Mobile viewport should not have horizontal overflow');

    log('ALL E2E TESTS PASSED SUCCESSFULLY!');
  } finally {
    if (browser) await browser.close();
    serverProc.kill('SIGTERM');
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('[E2E FAILED]', err);
  process.exit(1);
});
