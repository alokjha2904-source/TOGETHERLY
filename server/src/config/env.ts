import dotenv from 'dotenv';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const devFallbackSecret = crypto.createHash('sha256').update('togetherly-local-dev-secret-change-in-prod').digest('hex');

export const env = {
  port: Number(process.env.PORT || 4000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || devFallbackSecret,
  databaseUrl: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/togetherly?schema=public',
  useEmbeddedPostgres: process.env.USE_EMBEDDED_POSTGRES !== 'false',
  embeddedPgPort: Number(process.env.EMBEDDED_PG_PORT || 54329),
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
  isProd: process.env.NODE_ENV === 'production',
};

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
