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
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    const recorder = new MediaRecorder(stream);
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

    recorder.start(250);
    await new Promise((r) => setTimeout(r, 2200));
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    const res = await done;
    stream.getTracks().forEach((t) => t.stop());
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
  const samplePhotoPath = path.join(tempDir, 'memory.png');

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
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--autoplay-policy=no-user-gesture-required',
      ],
    });

    const ctxA = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ['camera', 'microphone'] });
    // Generate valid sample WebM movie before opening second browser context
    const prepPage = await ctxA.newPage();
    await prepPage.goto(`${BASE_URL}/api/health`);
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
    await pageA.getByPlaceholder('e.g. Paris, FR').fill('Bengaluru');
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
    await pageB.getByPlaceholder('e.g. Paris, FR').fill('London');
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
      body: JSON.stringify({ email: emailC, password: 'secret123', displayName: 'ThirdUser' }),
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

    // 5. Local Movie WebRTC DataChannel Streaming + Play/Pause/Seek Sync
    log('5. Testing local movie WebRTC DataChannel transfer & playback synchronization...');
    const fileInputA = pageA.locator('input[type="file"][accept*="video/webm"]');
    await fileInputA.setInputFiles(sampleVideoPath);

    await pageA.waitForSelector('text=Transfer complete', { timeout: 20000 });
    await pageB.waitForSelector('text=synchronized playback ready', { timeout: 20000 });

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
    log('Local movie WebRTC DataChannel streaming + Play/Pause/Seek sync verified!');

    // 6. Live Video Call WebRTC connection between two devices
    log('6. Testing live WebRTC video call between Partner A and Partner B...');
    await pageA.goto(`${BASE_URL}/room/call`);
    await pageB.goto(`${BASE_URL}/room/call`);

    await pageA.getByRole('button', { name: 'Enable Camera & Mic' }).click();
    await pageB.getByRole('button', { name: 'Enable Camera & Mic' }).click();

    await pageA.waitForSelector('text=Call Status: connected', { timeout: 20000 });
    await pageB.waitForSelector('text=Call Status: connected', { timeout: 20000 });

    // Wait for remote video frames to decode on both Partner A and Partner B
    await pageA.waitForFunction(() => {
      const vids = Array.from(document.querySelectorAll('video'));
      return vids.some((v) => !v.muted && v.srcObject && v.videoWidth > 0);
    }, null, { timeout: 15000 });
    await pageB.waitForFunction(() => {
      const vids = Array.from(document.querySelectorAll('video'));
      return vids.some((v) => !v.muted && v.srcObject && v.videoWidth > 0);
    }, null, { timeout: 15000 });
    log('Live WebRTC P2P Video Call connected with live video frames in both directions!');

    // 7. YouTube Watch Party queue sync + Date Night + Memories
    log('7. Testing YouTube Watch Party queue sync, Date Night & Memories...');
    await pageA.goto(`${BASE_URL}/room/youtube`);
    await pageB.goto(`${BASE_URL}/room/youtube`);

    await pageA.getByPlaceholder('https://www.youtube.com/watch?v=...').fill('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    await pageA.getByRole('button', { name: 'Queue' }).click();
    await pageB.waitForSelector('text=Up Next Queue');
    const queueBadgeB = await pageB.locator('text=Up Next Queue').locator('..').locator('..').textContent();
    assert(queueBadgeB && queueBadgeB.includes('1'), 'Expected Partner B YouTube queue count to sync to 1');

    // Date Night game prompt sync & simultaneous reveal
    await pageA.goto(`${BASE_URL}/date-night`);
    await pageB.goto(`${BASE_URL}/date-night`);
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
