import { Router } from 'express';
import { getPrisma } from '../db/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { chatMediaUpload } from '../middleware/upload.js';
import { CURATED_ROMANTIC_GIFS } from '../utils/prompts.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/messages', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Join a private room to access couple chat' });
      return;
    }

    const limit = Math.min(Number(req.query.limit || 80), 200);
    const prisma = getPrisma();

    const messages = await prisma.message.findMany({
      where: { roomId: req.user.roomId },
      orderBy: { createdAt: 'asc' },
      take: limit,
      include: {
        sender: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
      },
    });

    res.json({ messages });
  } catch (err) {
    console.error('[Chat Fetch]', err);
    res.status(500).json({ error: 'Failed to fetch chat history' });
  }
});

router.post('/upload', requireAuth, chatMediaUpload.single('file'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Join a private room before sharing media' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No media file attached' });
      return;
    }

    const mediaUrl = `/api/uploads/chat/${req.file.filename}`;
    const mediaType = req.file.mimetype.startsWith('audio/') ? 'voice' : 'image';
    res.status(201).json({ mediaUrl, mediaType });
  } catch (err) {
    console.error('[Chat Upload]', err);
    res.status(500).json({ error: 'Failed to upload media' });
  }
});

router.post('/read', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'No active room' });
      return;
    }

    const prisma = getPrisma();
    const now = new Date();
    await prisma.message.updateMany({
      where: {
        roomId: req.user.roomId,
        senderId: { not: req.user.id },
        readAt: null,
      },
      data: { readAt: now },
    });

    res.json({ readAt: now.toISOString() });
  } catch (err) {
    console.error('[Chat Mark Read]', err);
    res.status(500).json({ error: 'Failed to update read receipts' });
  }
});

router.get('/gifs', requireAuth, async (req, res) => {
  try {
    const query = String(req.query.q || '').trim().toLowerCase();
    if (env.tenorApiKey && query) {
      try {
        const url = new URL('https://tenor.googleapis.com/v2/search');
        url.searchParams.set('q', `${query} romantic love`);
        url.searchParams.set('key', env.tenorApiKey);
        url.searchParams.set('limit', '12');
        url.searchParams.set('media_filter', 'gif');
        const response = await fetch(url);
        if (response.ok) {
          const data = (await response.json()) as {
            results?: Array<{ id: string; content_description?: string; media_formats?: { gif?: { url: string } } }>;
          };
          const gifs = (data.results || [])
            .filter((r) => r.media_formats?.gif?.url)
            .map((r) => ({
              id: r.id,
              title: r.content_description || 'Romantic GIF',
              tag: query,
              url: r.media_formats!.gif!.url,
            }));
          if (gifs.length > 0) {
            res.json({ gifs, source: 'tenor' });
            return;
          }
        }
      } catch {
        // Fall back seamlessly to curated library
      }
    }

    const filtered = query
      ? CURATED_ROMANTIC_GIFS.filter(
          (g) => g.title.toLowerCase().includes(query) || g.tag.toLowerCase().includes(query),
        )
      : CURATED_ROMANTIC_GIFS;

    res.json({
      gifs: filtered.length > 0 ? filtered : CURATED_ROMANTIC_GIFS,
      source: 'curated',
    });
  } catch (err) {
    console.error('[GIF Search]', err);
    res.json({ gifs: CURATED_ROMANTIC_GIFS, source: 'curated' });
  }
});

export default router;
