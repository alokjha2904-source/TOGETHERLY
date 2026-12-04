import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

router.get('/meta', requireAuth, async (req, res) => {
  const videoId = String(req.query.videoId || '').trim();
  if (!VIDEO_ID_REGEX.test(videoId)) {
    res.status(400).json({ error: 'Invalid YouTube video ID' });
    return;
  }

  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`,
    )}&format=json`;
    const response = await fetch(oembedUrl, {
      signal: AbortSignal.timeout(4000),
    });

    if (!response.ok) {
      res.json({
        videoId,
        title: `YouTube Video (${videoId})`,
        authorName: null,
        thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        embedHint: response.status === 401 || response.status === 403 ? 'restricted' : 'unknown',
      });
      return;
    }

    const data = (await response.json()) as {
      title?: string;
      author_name?: string;
      thumbnail_url?: string;
    };

    res.json({
      videoId,
      title: data.title || `YouTube Video (${videoId})`,
      authorName: data.author_name || null,
      thumbnailUrl: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      embedHint: 'ok',
    });
  } catch {
    res.json({
      videoId,
      title: `YouTube Video (${videoId})`,
      authorName: null,
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      embedHint: 'offline-fallback',
    });
  }
});

export default router;
