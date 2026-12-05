import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const EmbeddedPostgres = require(path.resolve(process.cwd(), 'server/node_modules/embedded-postgres/dist/index.js')).default;

function getFreeIpv4Port(preferred) {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', () => {
      const fallback = net.createServer();
      fallback.unref();
      fallback.on('error', reject);
      fallback.listen(0, '127.0.0.1', () => {
        const addr = fallback.address();
        const port = typeof addr === 'object' && addr ? addr.port : 0;
        fallback.close(() => resolve(port));
      });
    });
    srv.listen(preferred, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : preferred;
      srv.close(() => resolve(port));
    });
  });
}

function log(msg) {
  console.log(`[PROD TEST] ${msg}`);
}

async function waitForHealth(url, proc, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (proc.exitCode !== null) {
      throw new Error(`Server process exited prematurely with code ${proc.exitCode}`);
    }
    try {
      const res = await fetch(`${url}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Production server did not become healthy within ${timeoutMs}ms`);
}

async function run() {
  const PORT = await getFreeIpv4Port(4098);
  const PG_PORT = await getFreeIpv4Port(54335);
  const BASE_URL = `http://127.0.0.1:${PORT}`;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'togetherly-prod-'));
  const pgDataDir = path.join(tempDir, 'pgdata');
  const uploadDir = path.join(tempDir, 'persistent-uploads');

  // 1. Verify fail-fast when NODE_ENV=production and JWT_SECRET is missing
  log('1. Verifying strict production JWT_SECRET validation...');
  const badBoot = spawnSync('node', ['server/dist/index.js'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      JWT_SECRET: '',
      DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${PG_PORT}/togetherly?schema=public`,
    },
    encoding: 'utf8',
  });
  assert.notEqual(badBoot.status, 0, 'Production server must fail fast without a strong JWT_SECRET');
  assert(
    badBoot.stderr.includes('JWT_SECRET must be set'),
    `Expected clear JWT_SECRET config error, got: ${badBoot.stderr}`,
  );
  log('Confirmed: production fails fast when JWT_SECRET is missing or weak.');

  // 2. Start fresh standalone PostgreSQL simulating Railway Managed Postgres
  log('2. Booting clean standalone PostgreSQL instance (simulating fresh Railway Postgres)...');
  const pg = new EmbeddedPostgres({
    databaseDir: pgDataDir,
    user: 'postgres',
    password: 'postgres',
    port: PG_PORT,
    persistent: false,
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => {},
  });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('togetherly');

  const dbUrl = `postgresql://postgres:postgres@127.0.0.1:${PG_PORT}/togetherly?schema=public`;

  let serverProc;
  try {
    log('3. Booting Togetherly in NODE_ENV=production (testing prisma migrate deploy + Railway env)...');
    serverProc = spawn('node', ['server/dist/index.js'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        NODE_ENV: 'production',
        PORT: String(PORT),
        JWT_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
        DATABASE_URL: dbUrl,
        USE_EMBEDDED_POSTGRES: 'false',
        AUTO_MIGRATE: 'true',
        UPLOAD_DIR: uploadDir,
        RAILWAY_PUBLIC_DOMAIN: `127.0.0.1:${PORT}`,
        CLIENT_ORIGIN: `http://127.0.0.1:${PORT}`,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    serverProc.stdout.on('data', (d) => process.stdout.write(`[SERVER] ${d}`));
    serverProc.stderr.on('data', (d) => process.stderr.write(`[SERVER ERR] ${d}`));

    const health = await waitForHealth(BASE_URL, serverProc);
    assert.equal(health.status, 'ok');
    assert.equal(health.database, 'connected');
    assert.equal(health.databaseMode, 'external');
    log(`Production health OK: ${JSON.stringify(health)}`);

    // 4. Test SPA Routing & Unknown API JSON 404
    log('4. Testing single-service React SPA deep routing & JSON 404 handling...');
    for (const route of ['/', '/auth', '/dashboard', '/room/movie', '/date-night', '/memories']) {
      const res = await fetch(`${BASE_URL}${route}`);
      assert.equal(res.status, 200, `Expected 200 for SPA route ${route}`);
      const html = await res.text();
      assert(html.includes('<div id="root"></div>'), `Expected React index.html on ${route}`);
    }

    const notFoundApi = await fetch(`${BASE_URL}/api/does-not-exist`);
    assert.equal(notFoundApi.status, 404);
    const nfJson = await notFoundApi.json();
    assert.equal(nfJson.error, 'API endpoint not found');

    // 5. Test Auth Signup/Login + Room + Persistent UPLOAD_DIR + Multer JSON error + Orphan cleanup
    log('5. Testing signup, login, persistent UPLOAD_DIR, Multer JSON error, and file cleanup...');
    const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: `http://127.0.0.1:${PORT}`,
      },
      body: JSON.stringify({
        email: 'prodtest@example.com',
        password: 'strongpassword123',
        displayName: 'ProdPartner',
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert(regData.token, 'Expected JWT token on register');

    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'prodtest@example.com',
        password: 'strongpassword123',
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginData = await loginRes.json();
    const token = loginData.token;

    const roomRes = await fetch(`${BASE_URL}/api/rooms/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ name: 'Production Sanctuary' }),
    });
    assert.equal(roomRes.status, 201);

    // Invalid upload MIME should return JSON 400 (never HTML 500)
    const badForm = new FormData();
    badForm.append('photo', new Blob(['hello'], { type: 'text/plain' }), 'bad.txt');
    badForm.append('title', 'Bad File');
    const badUploadRes = await fetch(`${BASE_URL}/api/memories`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: badForm,
    });
    assert.equal(badUploadRes.status, 400);
    const badUploadJson = await badUploadRes.json();
    assert(badUploadJson.error.includes('Only JPEG, PNG, WEBP, or GIF'), `Unexpected error: ${badUploadJson.error}`);

    // Valid PNG upload stored inside custom UPLOAD_DIR
    const pngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    );
    const okForm = new FormData();
    okForm.append('photo', new Blob([pngBytes], { type: 'image/png' }), 'ok.png');
    okForm.append('title', 'Persistent Volume Test');
    const memRes = await fetch(`${BASE_URL}/api/memories`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: okForm,
    });
    assert.equal(memRes.status, 201);
    const { memory } = await memRes.json();
    const filename = path.basename(memory.imageUrl);
    const diskPath = path.join(uploadDir, 'images', filename);
    assert(fs.existsSync(diskPath), `Expected uploaded file at ${diskPath}`);

    // Protected upload check
    const unauthRes = await fetch(`${BASE_URL}${memory.imageUrl}`);
    assert.equal(unauthRes.status, 401);
    const authRes = await fetch(`${BASE_URL}${memory.imageUrl}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(authRes.status, 200);

    // Delete memory -> confirm orphan file cleanup on disk
    const delRes = await fetch(`${BASE_URL}/api/memories/${memory.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(delRes.status, 200);
    assert(!fs.existsSync(diskPath), 'Expected file to be deleted from UPLOAD_DIR after memory delete');

    log('ALL PRODUCTION CHECKS PASSED SUCCESSFULLY!');
  } finally {
    if (serverProc && serverProc.exitCode === null) {
      serverProc.kill('SIGTERM');
    }
    await Promise.race([pg.stop().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // Windows handle cleanup best-effort
    }
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[PROD TEST FAILED]', err);
    process.exit(1);
  });
