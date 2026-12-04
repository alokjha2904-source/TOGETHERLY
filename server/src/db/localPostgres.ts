import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import EmbeddedPostgres from 'embedded-postgres';
import { env } from '../config/env.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '../..');

let embeddedPg: EmbeddedPostgres | null = null;

function isTcpReachable(host: string, port: number, timeoutMs = 1200): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok: boolean) => {
      if (!settled) {
        settled = true;
        socket.destroy();
        resolve(ok);
      }
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

function parseHostPort(dbUrl: string): { host: string; port: number; dbName: string } {
  try {
    const u = new URL(dbUrl);
    return {
      host: u.hostname || 'localhost',
      port: Number(u.port || 5432),
      dbName: u.pathname.replace(/^\//, '') || 'togetherly',
    };
  } catch {
    return { host: 'localhost', port: 5432, dbName: 'togetherly' };
  }
}

async function pushPrismaSchema(databaseUrl: string): Promise<void> {
  const prismaEntry = path.resolve(serverRoot, 'node_modules', 'prisma', 'build', 'index.js');
  const schemaPath = path.resolve(serverRoot, 'prisma', 'schema.prisma');
  await execFileAsync(
    process.execPath,
    [prismaEntry, 'db', 'push', '--skip-generate', '--schema', schemaPath],
    {
      cwd: serverRoot,
      env: { ...process.env, DATABASE_URL: databaseUrl },
    },
  );
}

/**
 * Connects to the configured PostgreSQL database, or starts a local embedded PostgreSQL
 * runtime in development if no external Postgres is listening and USE_EMBEDDED_POSTGRES is enabled.
 */
export async function ensureDatabaseReady(): Promise<{ mode: 'external' | 'embedded'; url: string }> {
  const { host, port } = parseHostPort(env.databaseUrl);
  const externalUp = await isTcpReachable(host, port);

  if (externalUp) {
    process.env.DATABASE_URL = env.databaseUrl;
    return { mode: 'external', url: env.databaseUrl };
  }

  if (!env.useEmbeddedPostgres) {
    throw new Error(
      `PostgreSQL is not reachable at ${host}:${port} and USE_EMBEDDED_POSTGRES=false. Please start PostgreSQL or update DATABASE_URL.`,
    );
  }

  const dataDir = path.resolve(serverRoot, '.pgdata');
  const pgPort = env.embeddedPgPort;
  const embeddedUrl = `postgresql://postgres:postgres@127.0.0.1:${pgPort}/togetherly?schema=public`;

  const alreadyListening = await isTcpReachable('127.0.0.1', pgPort);
  if (!alreadyListening) {
    const pg = new EmbeddedPostgres({
      databaseDir: dataDir,
      user: 'postgres',
      password: 'postgres',
      port: pgPort,
      persistent: true,
      onLog: () => {
        // Suppress verbose postgres startup noise
      },
      onError: (err) => {
        console.error('[EmbeddedPostgres]', err);
      },
    });

    const isInitialized = fs.existsSync(path.join(dataDir, 'PG_VERSION'));
    if (!isInitialized) {
      await pg.initialise();
    }
    await pg.start();
    embeddedPg = pg;

    try {
      await pg.createDatabase('togetherly');
    } catch {
      // Database already exists on persistent restart
    }
  }

  process.env.DATABASE_URL = embeddedUrl;
  await pushPrismaSchema(embeddedUrl);
  console.log(`[DB] Local embedded PostgreSQL ready on port ${pgPort}`);
  return { mode: 'embedded', url: embeddedUrl };
}

export async function stopEmbeddedPostgres(): Promise<void> {
  if (embeddedPg) {
    try {
      await embeddedPg.stop();
    } catch {
      // Ignore shutdown error
    }
    embeddedPg = null;
  }
}
