import dotenv from 'dotenv';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const isProd = process.env.NODE_ENV === 'production';
const PLACEHOLDER_SECRET = 'replace-with-a-strong-random-64-char-secret';
const devFallbackSecret = crypto
  .createHash('sha256')
  .update('togetherly-local-dev-secret-change-in-prod')
  .digest('hex');

function resolveJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (isProd) {
    if (!configured || configured === PLACEHOLDER_SECRET || configured.length < 32) {
      throw new Error(
        '[Config Error] JWT_SECRET must be set to a strong random string (>= 32 characters) in production.',
      );
    }
    return configured;
  }
  return configured || devFallbackSecret;
}

function resolveDatabaseUrl(): string {
  const configured = process.env.DATABASE_URL?.trim();
  if (isProd && !configured) {
    throw new Error(
      '[Config Error] DATABASE_URL is required in production (connect Railway PostgreSQL or provide a PostgreSQL URL).',
    );
  }
  return configured || 'postgresql://postgres:postgres@localhost:5432/togetherly?schema=public';
}

function buildAllowedOrigins(): string[] {
  const origins = new Set<string>();
  const raw = process.env.CLIENT_ORIGIN || 'http://localhost:5173';
  raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((o) => origins.add(o));

  if (process.env.RAILWAY_PUBLIC_DOMAIN) {
    const domain = process.env.RAILWAY_PUBLIC_DOMAIN.trim();
    if (domain) {
      origins.add(`https://${domain}`);
      origins.add(`http://${domain}`);
    }
  }
  if (process.env.RENDER_EXTERNAL_URL) {
    origins.add(process.env.RENDER_EXTERNAL_URL.trim());
  }
  // Capacitor native mobile app origins (Android/iOS)
  origins.add('capacitor://localhost');
  origins.add('https://localhost');
  origins.add('http://localhost');
  return Array.from(origins);
}

const defaultUploadDir = path.resolve(__dirname, '../../uploads');

export const env = {
  port: Number(process.env.PORT || 4000),
  isProd,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  allowedOrigins: buildAllowedOrigins(),
  jwtSecret: resolveJwtSecret(),
  databaseUrl: resolveDatabaseUrl(),
  useEmbeddedPostgres: !isProd && process.env.USE_EMBEDDED_POSTGRES !== 'false',
  embeddedPgPort: Number(process.env.EMBEDDED_PG_PORT || 54329),
  autoMigrate: process.env.AUTO_MIGRATE !== 'false',
  uploadDir: process.env.UPLOAD_DIR ? path.resolve(process.env.UPLOAD_DIR) : defaultUploadDir,
  stunUrls: (process.env.STUN_URLS || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  turnUrls: (process.env.TURN_URLS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  turnUsername: process.env.TURN_USERNAME || '',
  turnCredential: process.env.TURN_CREDENTIAL || '',
  turnSharedSecret: process.env.TURN_SHARED_SECRET || '',
  tenorApiKey: process.env.TENOR_API_KEY || '',
  youtubeApiKey: process.env.YOUTUBE_API_KEY || '',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom: process.env.SMTP_FROM || 'TOGETHERLY <no-reply@togetherly.app>',
};

/**
 * Validates incoming request Origin for both Express CORS and Socket.IO handshakes.
 * Automatically permits same-origin requests (required for single-service Railway/Render deploys)
 * and configured CLIENT_ORIGIN / RAILWAY_PUBLIC_DOMAIN entries.
 */
export function isOriginAllowed(origin: string | undefined, requestHost: string | undefined): boolean {
  if (!origin) return true;
  if (env.allowedOrigins.includes(origin)) return true;

  try {
    const parsedOrigin = new URL(origin);
    if (requestHost && parsedOrigin.host.toLowerCase() === requestHost.toLowerCase()) {
      return true;
    }
    if (!env.isProd && (parsedOrigin.hostname === 'localhost' || parsedOrigin.hostname === '127.0.0.1')) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

/**
 * Builds ICE servers list for WebRTC PeerConnections.
 * If TURN_SHARED_SECRET is configured, generates short-lived HMAC-SHA1 coturn REST credentials
 * so long-term secrets never reach clients.
 */
export function buildIceServers(userId: string): { iceServers: IceServerConfig[]; hasTurn: boolean } {
  const iceServers: IceServerConfig[] = [];

  if (env.stunUrls.length > 0) {
    iceServers.push({ urls: env.stunUrls });
  }

  let hasTurn = false;
  if (env.turnUrls.length > 0) {
    if (env.turnSharedSecret) {
      const ttl = 12 * 3600;
      const unixExpiry = Math.floor(Date.now() / 1000) + ttl;
      const username = `${unixExpiry}:${userId}`;
      const credential = crypto
        .createHmac('sha1', env.turnSharedSecret)
        .update(username)
        .digest('base64');
      iceServers.push({
        urls: env.turnUrls,
        username,
        credential,
      });
      hasTurn = true;
    } else if (env.turnUsername && env.turnCredential) {
      iceServers.push({
        urls: env.turnUrls,
        username: env.turnUsername,
        credential: env.turnCredential,
      });
      hasTurn = true;
    }
  }

  return { iceServers, hasTurn };
}
