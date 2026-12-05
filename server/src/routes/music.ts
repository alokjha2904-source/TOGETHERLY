import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { ALL_BOLLYWOOD_TRACKS, BOLLYWOOD_STATIONS } from '../utils/bollywoodCatalog.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/stations', requireAuth, (_req, res) => {
  res.json({ stations: BOLLYWOOD_STATIONS });
});

router.get('/search', requireAuth, async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.json({ tracks: ALL_BOLLYWOOD_TRACKS, source: 'curated' });
    return;
  }

  // Direct YouTube URL / ID check
  const ytMatch = q.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/) || (q.length === 11 && /^[a-zA-Z0-9_-]{11}$/.test(q) ? [q, q] : null);
  if (ytMatch) {
    const videoId = ytMatch[1];
    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
        { signal: AbortSignal.timeout(4000) },
      );
      if (oembedRes.ok) {
        const meta = (await oembedRes.json()) as { title?: string; author_name?: string };
        res.json({
          tracks: [
            {
              id: `yt-${videoId}`,
              videoId,
              title: meta.title || `YouTube Track (${videoId})`,
              artist: meta.author_name || 'YouTube Music',
              stationId: 'custom',
              durationSec: 0,
              vibe: 'Custom Queue',
            },
          ],
          source: 'oembed',
        });
        return;
      }
    } catch {
      // Fallback
    }
    res.json({
      tracks: [
        {
          id: `yt-${videoId}`,
          videoId,
          title: `YouTube Track (${videoId})`,
          artist: 'Custom Song',
          stationId: 'custom',
          durationSec: 0,
          vibe: 'Custom Queue',
        },
      ],
      source: 'direct-id',
    });
    return;
  }

  // Optional YouTube Data API v3 live search if configured
  if (env.youtubeApiKey) {
    try {
      const apiUrl = new URL('https://www.googleapis.com/youtube/v3/search');
      apiUrl.searchParams.set('part', 'snippet');
      apiUrl.searchParams.set('type', 'video');
      apiUrl.searchParams.set('videoEmbeddable', 'true');
      apiUrl.searchParams.set('maxResults', '10');
      apiUrl.searchParams.set('q', `${q} bollywood romantic song`);
      apiUrl.searchParams.set('key', env.youtubeApiKey);
      const ytRes = await fetch(apiUrl, { signal: AbortSignal.timeout(5000) });
      if (ytRes.ok) {
        const data = (await ytRes.json()) as {
          items?: Array<{ id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string } }>;
        };
        const results = (data.items || [])
          .filter((item) => item.id?.videoId)
          .map((item) => ({
            id: `yt-${item.id!.videoId}`,
            videoId: item.id!.videoId!,
            title: item.snippet?.title || 'Romantic Track',
            artist: item.snippet?.channelTitle || 'YouTube',
            stationId: 'search',
            durationSec: 0,
            vibe: 'Search Result',
          }));
        if (results.length > 0) {
          res.json({ tracks: results, source: 'youtube-api' });
          return;
        }
      }
    } catch {
      // Fallback to curated catalog
    }
  }

  const lower = q.toLowerCase();
  const matched = ALL_BOLLYWOOD_TRACKS.filter(
    (t) =>
      t.title.toLowerCase().includes(lower) ||
      t.artist.toLowerCase().includes(lower) ||
      t.vibe.toLowerCase().includes(lower),
  );
  res.json({
    tracks: matched.length > 0 ? matched : ALL_BOLLYWOOD_TRACKS,
    source: 'curated',
    note: matched.length === 0 ? 'No exact catalog match; showing curated Bollywood tracks (or paste any YouTube song link above).' : undefined,
  });
});

export default router;
