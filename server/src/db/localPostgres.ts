import net from 'node:net';
import path from 'node:path';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';

const execFileAsync = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serverRoot = path.resolve(__dirname, '../..');

interface EmbeddedPgHandle {
  stop: () => Promise<void>;
}

interface EmbeddedPostgresInstance extends EmbeddedPgHandle {
  initialise: () => Promise<void>;
  start: () => Promise<void>;
  createDatabase: (name: string) => Promise<void>;
}

type EmbeddedPostgresConstructor = new (options: {
  databaseDir: string;
  user: string;
  password: string;
  port: number;
  persistent: boolean;
  initdbFlags?: string[];
  onLog?: (msg: string) => void;
  onError?: (err: unknown) => void;
}) => EmbeddedPostgresInstance;

let embeddedPg: EmbeddedPgHandle | null = null;

function isTcpReachable(host: string, port: number, timeoutMs = 1500): Promise<boolean> {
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

async function runPrismaCommand(args: string[], databaseUrl: string): Promise<void> {
  const prismaEntry = path.resolve(serverRoot, 'node_modules', 'prisma', 'build', 'index.js');
  const schemaPath = path.resolve(serverRoot, 'prisma', 'schema.prisma');
  await execFileAsync(
    process.execPath,
    [prismaEntry, ...args, '--schema', schemaPath],
    {
      cwd: serverRoot,
      env: { ...process.env, DATABASE_URL: databaseUrl },
    },
  );
}

async function deployOrPushExternalSchema(databaseUrl: string): Promise<void> {
  if (!env.autoMigrate) return;
  const migrationsDir = path.resolve(serverRoot, 'prisma', 'migrations');
  const hasMigrations =
    fs.existsSync(migrationsDir) &&
    fs.readdirSync(migrationsDir).some((entry) => fs.statSync(path.join(migrationsDir, entry)).isDirectory());

  if (hasMigrations) {
    await runPrismaCommand(['migrate', 'deploy'], databaseUrl);
    console.log('[DB] Prisma migrations verified / applied.');
  } else {
    await runPrismaCommand(['db', 'push', '--skip-generate'], databaseUrl);
    console.log('[DB] Prisma schema synchronized.');
  }
}

/**
 * Ensures PostgreSQL is ready and schema is migrated.
 * - Production: always connects to DATABASE_URL (with retry for cloud DB warmup) and runs `prisma migrate deploy`.
 * - Development: uses external DATABASE_URL if reachable, otherwise boots local embedded-postgres when enabled.
 */
export async function ensureDatabaseReady(): Promise<{ mode: 'external' | 'embedded'; url: string }> {
  if (env.isProd || !env.useEmbeddedPostgres) {
    process.env.DATABASE_URL = env.databaseUrl;
    let lastErr: unknown;
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        await deployOrPushExternalSchema(env.databaseUrl);
        return { mode: 'external', url: env.databaseUrl };
      } catch (err) {
        lastErr = err;
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[DB] Connection/migration attempt ${attempt}/5 failed (${msg}), retrying in 2s...`);
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('Failed to connect/migrate external PostgreSQL');
  }

  const { host, port } = parseHostPort(env.databaseUrl);
  const externalUp = await isTcpReachable(host, port);

  if (externalUp) {
    process.env.DATABASE_URL = env.databaseUrl;
    await deployOrPushExternalSchema(env.databaseUrl);
    return { mode: 'external', url: env.databaseUrl };
  }

  const dataDir = path.resolve(serverRoot, '.pgdata');
  const pgPort = env.embeddedPgPort;
  const embeddedUrl = `postgresql://postgres:postgres@127.0.0.1:${pgPort}/togetherly?schema=public`;

  const alreadyListening = await isTcpReachable('127.0.0.1', pgPort);
  if (!alreadyListening) {
    const optionalPkg = 'embedded-postgres';
    let EmbeddedPostgres: EmbeddedPostgresConstructor;
    try {
      const mod = (await import(optionalPkg)) as { default: EmbeddedPostgresConstructor };
      EmbeddedPostgres = mod.default;
    } catch {
      throw new Error(
        'Optional package "embedded-postgres" is not installed. Start PostgreSQL or configure DATABASE_URL.',
      );
    }

    const pg = new EmbeddedPostgres({
      databaseDir: dataDir,
      user: 'postgres',
      password: 'postgres',
      port: pgPort,
      persistent: true,
      initdbFlags: ['--encoding=UTF8', '--locale=C'],
      onLog: () => {},
      onError: (err: unknown) => {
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
  await runPrismaCommand(['db', 'push', '--skip-generate'], embeddedUrl);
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
