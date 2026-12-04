import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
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

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function bootstrap() {
  const dbStatus = await ensureDatabaseReady();
  const prisma = getPrisma();
  await prisma.$connect();

  const app = express();
  const httpServer = http.createServer(app);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    }),
  );

  const allowedOrigins = env.clientOrigin.split(',').map((s) => s.trim());
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '4mb' }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      app: 'TOGETHERLY',
      databaseMode: dbStatus.mode,
      timestamp: new Date().toISOString(),
    });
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

  // Serve built client in production if present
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
  }

  setupSocketServer(httpServer);

  httpServer.listen(env.port, () => {
    console.log(`[Togetherly Server] Listening on http://localhost:${env.port} (${dbStatus.mode} PostgreSQL)`);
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
