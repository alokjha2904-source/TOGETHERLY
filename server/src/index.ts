import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { env, isOriginAllowed } from './config/env.js';
import { ensureDatabaseReady, stopEmbeddedPostgres } from './db/localPostgres.js';
import { disconnectPrisma, getPrisma } from './db/prisma.js';
import { setupSocketServer } from './socket/index.js';
import authRoutes from './routes/auth.js';
import roomRoutes from './routes/rooms.js';
import chatRoutes from './routes/chat.js';
import memoriesRoutes from './routes/memories.js';
import dashboardRoutes from './routes/dashboard.js';
import dateNightRoutes from './routes/dateNight.js';
import rtcRoutes from './routes/rtc.js';
import youtubeRoutes from './routes/youtube.js';
import uploadsRoutes from './routes/uploads.js';
import streaksRoutes, { attachStreaksSocket } from './routes/streaks.js';
import musicRoutes from './routes/music.js';
import watchRoutes from './routes/watch.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function bootstrap() {
  const dbStatus = await ensureDatabaseReady();
  const prisma = getPrisma();
  await prisma.$connect();

  const app = express();
  const httpServer = http.createServer(app);

  // Required behind Railway/Render/Nginx reverse proxies for accurate client IP & rate limiting
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  app.use(
    cors((req, callback) => {
      const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
      const host = typeof req.headers.host === 'string' ? req.headers.host : undefined;
      if (isOriginAllowed(origin, host)) {
        callback(null, { origin: true, credentials: true });
      } else {
        callback(null, { origin: false });
      }
    }),
  );

  app.use(express.json({ limit: '4mb' }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 150,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please try again in a few minutes.' },
  });

  app.get('/api/health', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({
        status: 'ok',
        app: 'TOGETHERLY',
        database: 'connected',
        databaseMode: dbStatus.mode,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      console.error('[Health Check Failed]', err);
      res.status(503).json({
        status: 'degraded',
        app: 'TOGETHERLY',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/rooms', roomRoutes);
  app.use('/api/chat', chatRoutes);
  app.use('/api/memories', memoriesRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/date-night', dateNightRoutes);
  app.use('/api/rtc', rtcRoutes);
  app.use('/api/youtube', youtubeRoutes);
  app.use('/api/uploads', uploadsRoutes);
  app.use('/api/streaks', streaksRoutes);
  app.use('/api/music', musicRoutes);
  app.use('/api/watch', watchRoutes);

  // Return JSON 404 for unknown API paths instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Global Express JSON error handler (Multer limits, malformed JSON, upload filters)
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      const status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
      res.status(status).json({
        error: err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds maximum allowed size' : err.message,
      });
      return;
    }

    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request payload' });
      return;
    }

    if (err instanceof Error) {
      const msg = err.message;
      if (msg.includes('allowed') || msg.includes('Unsupported media')) {
        res.status(400).json({ error: msg });
        return;
      }
      console.error('[Express Error]', err);
    }

    res.status(500).json({ error: 'Internal server error' });
  });

  // Serve built React frontend as single full-stack application
  const clientDist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  } else {
    console.warn('[Client Dist] client/dist not found — API-only mode.');
  }

  const io = setupSocketServer(httpServer);
  attachStreaksSocket(io);

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(
      `[Togetherly Server] Listening on http://0.0.0.0:${env.port} (${env.isProd ? 'production' : 'development'}, ${dbStatus.mode} PostgreSQL)`,
    );
    if (env.isProd && env.turnUrls.length === 0) {
      console.warn(
        '[WebRTC] TURN_URLS is empty. Calls and DataChannel streams will use STUN only and may fail across strict NAT/CGNAT networks.',
      );
    }
  });

  const shutdown = async () => {
    httpServer.close();
    await disconnectPrisma();
    await stopEmbeddedPostgres();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('[Fatal Boot Error]', err);
  process.exit(1);
});
