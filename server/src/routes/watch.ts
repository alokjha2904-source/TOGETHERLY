import { Router } from 'express';
import dns from 'node:dns/promises';
import net from 'node:net';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

export interface ResolvedWatchSource {
  originalUrl: string;
  resolvedUrl: string;
  provider: 'youtube' | 'vimeo' | 'dailymotion' | 'twitch' | 'hls' | 'html5' | 'webpage';
  streamType: 'embed-api' | 'hls' | 'html5' | 'webpage';
  videoId: string | null;
  channelName?: string | null;
  title: string;
  posterUrl: string | null;
  iframeLikelyBlocked: boolean;
  note?: string;
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // link-local / metadata 169.254.0.0/16
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 203 && b === 113) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIp(rawIp: string): boolean {
  const ip = rawIp.trim().toLowerCase();
  if (ip.startsWith('::ffff:')) {
    return isPrivateIpv4(ip.slice(7));
  }
  const version = net.isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd')) return true; // ULA fc00::/7
    if (ip.startsWith('fe80') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) {
      return true; // link-local fe80::/10
    }
    if (ip.startsWith('ff')) return true; // multicast
    return false;
  }
  return true;
}

function assertSafeHostnameFormat(url: URL): void {
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only http:// and https:// URLs are supported');
  }
  const host = url.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain')
  ) {
    throw new Error('Local or internal hostnames are not permitted');
  }
  if (net.isIP(host) && isPrivateIp(host)) {
    throw new Error('Private or loopback IP addresses are not permitted');
  }
}

async function assertPublicHostDns(url: URL): Promise<void> {
  assertSafeHostnameFormat(url);
  const host = url.hostname;
  if (net.isIP(host)) return;
  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve target hostname');
  }
  for (const r of records) {
    if (isPrivateIp(r.address)) {
      throw new Error('Resolved IP points to a restricted private network');
    }
  }
}

function normalizeUrlInput(raw: string): URL {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) {
    throw new Error('Please enter a valid URL');
  }
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return new URL(withScheme);
}

function parseProviderFromUrl(url: URL): Omit<ResolvedWatchSource, 'originalUrl'> | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const path = url.pathname;

  // 1. YouTube
  if (
    host === 'youtu.be' ||
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      videoId = path.split('/').filter(Boolean)[0] || null;
    } else if (path.startsWith('/watch')) {
      videoId = url.searchParams.get('v');
    } else if (path.startsWith('/shorts/') || path.startsWith('/embed/') || path.startsWith('/live/')) {
      videoId = path.split('/')[2] || null;
    }
    if (videoId && /^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
      return {
        resolvedUrl: `https://www.youtube.com/embed/${videoId}?enablejsapi=1&playsinline=1`,
        provider: 'youtube',
        streamType: 'embed-api',
        videoId,
        title: `YouTube Video (${videoId})`,
        posterUrl: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        iframeLikelyBlocked: false,
      };
    }
  }

  // 2. Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const match = path.match(/\/(?:video\/|channels\/[^/]+\/|groups\/[^/]+\/videos\/)?(\d{5,15})/);
    if (match?.[1]) {
      const videoId = match[1];
      return {
        resolvedUrl: `https://player.vimeo.com/video/${videoId}?api=1`,
        provider: 'vimeo',
        streamType: 'embed-api',
        videoId,
        title: `Vimeo Video #${videoId}`,
        posterUrl: null,
        iframeLikelyBlocked: false,
      };
    }
  }

  // 3. Dailymotion
  if (host === 'dailymotion.com' || host === 'dai.ly' || host === 'geo.dailymotion.com') {
    let videoId: string | null = null;
    if (host === 'dai.ly') {
      videoId = path.split('/').filter(Boolean)[0] || null;
    } else {
      const m = path.match(/\/(?:embed\/)?video\/([a-zA-Z0-9]+)/);
      videoId = m?.[1] || null;
    }
    if (videoId) {
      return {
        resolvedUrl: `https://www.dailymotion.com/embed/video/${videoId}?api=postMessage`,
        provider: 'dailymotion',
        streamType: 'embed-api',
        videoId,
        title: `Dailymotion (${videoId})`,
        posterUrl: null,
        iframeLikelyBlocked: false,
      };
    }
  }

  // 4. Twitch (VOD or Live Channel)
  if (host === 'twitch.tv' || host === 'm.twitch.tv' || host === 'player.twitch.tv') {
    const vodMatch = path.match(/\/videos\/(\d+)/);
    const paramVid = url.searchParams.get('video');
    const paramChannel = url.searchParams.get('channel');
    if (vodMatch?.[1] || paramVid) {
      const vodId = vodMatch?.[1] || paramVid!;
      return {
        resolvedUrl: `https://player.twitch.tv/?video=v${vodId.replace(/^v/, '')}`,
        provider: 'twitch',
        streamType: 'embed-api',
        videoId: vodId.replace(/^v/, ''),
        channelName: null,
        title: `Twitch VOD #${vodId}`,
        posterUrl: null,
        iframeLikelyBlocked: false,
      };
    }
    const segs = path.split('/').filter(Boolean);
    const channel = paramChannel || (segs.length >= 1 && !['directory', 'downloads', 'jobs'].includes(segs[0]) ? segs[0] : null);
    if (channel) {
      return {
        resolvedUrl: `https://player.twitch.tv/?channel=${encodeURIComponent(channel)}`,
        provider: 'twitch',
        streamType: 'embed-api',
        videoId: null,
        channelName: channel,
        title: `Twitch Stream: ${channel}`,
        posterUrl: null,
        iframeLikelyBlocked: false,
      };
    }
  }

  // 5. Direct Stream URL by extension
  const cleanPath = path.toLowerCase();
  if (cleanPath.endsWith('.m3u8')) {
    return {
      resolvedUrl: url.toString(),
      provider: 'hls',
      streamType: 'hls',
      videoId: null,
      title: decodeURIComponent(path.split('/').pop() || 'Live HLS Stream'),
      posterUrl: null,
      iframeLikelyBlocked: false,
    };
  }
  if (/\.(mp4|mkv|webm|mov|m4v)$/.test(cleanPath)) {
    return {
      resolvedUrl: url.toString(),
      provider: 'html5',
      streamType: 'html5',
      videoId: null,
      title: decodeURIComponent(path.split('/').pop() || 'Direct Video Stream'),
      posterUrl: null,
      iframeLikelyBlocked: false,
    };
  }

  return null;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function extractMetaContent(html: string, attrName: string, attrValue: string): string | null {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const p1 = new RegExp(`<meta[^>]+${attrName}=["']${escaped}["'][^>]+content=["']([^"']+)["']`, 'i');
  const p2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${escaped}["']`, 'i');
  const match = html.match(p1) || html.match(p2);
  return match?.[1] ? decodeHtmlEntities(match[1].trim()) : null;
}

function resolveCandidateUrl(raw: string, baseUrl: string): string | null {
  try {
    const cleaned = decodeHtmlEntities(raw.replace(/\\\//g, '/').trim());
    const u = new URL(cleaned, baseUrl);
    assertSafeHostnameFormat(u);
    return u.toString();
  } catch {
    return null;
  }
}

async function readBoundedText(res: globalThis.Response, maxBytes = 900_000): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < maxBytes) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value);
    total += value.byteLength;
  }
  try {
    await reader.cancel();
  } catch {
    // Ignore cancel errors
  }
  const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
  return merged.toString('utf8');
}

async function fetchWithSafeRedirects(startUrl: URL): Promise<{ res: globalThis.Response; finalUrl: URL }> {
  let current = startUrl;
  for (let hop = 0; hop < 4; hop++) {
    await assertPublicHostDns(current);
    const res = await fetch(current.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/vnd.apple.mpegurl,video/*,*/*;q=0.8',
      },
      signal: AbortSignal.timeout(6000),
    });

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return { res, finalUrl: current };
      current = new URL(loc, current);
      continue;
    }
    return { res, finalUrl: current };
  }
  throw new Error('Too many redirects while resolving URL');
}

router.post('/resolve-url', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const rawUrl = String(req.body?.url || '');
    const parsedUrl = normalizeUrlInput(rawUrl);
    assertSafeHostnameFormat(parsedUrl);

    // Fast path known video platforms & direct extensions
    const directMatch = parseProviderFromUrl(parsedUrl);
    if (directMatch) {
      res.json({
        originalUrl: parsedUrl.toString(),
        ...directMatch,
      });
      return;
    }

    // Safely probe arbitrary web page or stream URL
    let probeResult: { res: globalThis.Response; finalUrl: URL };
    try {
      probeResult = await fetchWithSafeRedirects(parsedUrl);
    } catch (fetchErr) {
      // Fallback to webpage embed mode if upstream refuses server probe but hostname syntax is safe
      res.json({
        originalUrl: parsedUrl.toString(),
        resolvedUrl: parsedUrl.toString(),
        provider: 'webpage',
        streamType: 'webpage',
        videoId: null,
        title: parsedUrl.hostname,
        posterUrl: null,
        iframeLikelyBlocked: false,
        note:
          fetchErr instanceof Error
            ? `Loaded directly in synced web viewer (${fetchErr.message})`
            : 'Loaded in synced web viewer',
      } satisfies ResolvedWatchSource);
      return;
    }

    const { res: upstream, finalUrl } = probeResult;
    const redirectedDirect = parseProviderFromUrl(finalUrl);
    if (redirectedDirect) {
      res.json({
        originalUrl: parsedUrl.toString(),
        ...redirectedDirect,
      });
      return;
    }

    const contentType = (upstream.headers.get('content-type') || '').toLowerCase();
    if (contentType.includes('mpegurl') || contentType.includes('x-mpegurl')) {
      res.json({
        originalUrl: parsedUrl.toString(),
        resolvedUrl: finalUrl.toString(),
        provider: 'hls',
        streamType: 'hls',
        videoId: null,
        title: finalUrl.hostname,
        posterUrl: null,
        iframeLikelyBlocked: false,
      } satisfies ResolvedWatchSource);
      return;
    }

    if (contentType.startsWith('video/')) {
      res.json({
        originalUrl: parsedUrl.toString(),
        resolvedUrl: finalUrl.toString(),
        provider: 'html5',
        streamType: 'html5',
        videoId: null,
        title: decodeURIComponent(finalUrl.pathname.split('/').pop() || finalUrl.hostname),
        posterUrl: null,
        iframeLikelyBlocked: false,
      } satisfies ResolvedWatchSource);
      return;
    }

    const xfo = (upstream.headers.get('x-frame-options') || '').toUpperCase();
    const csp = (upstream.headers.get('content-security-policy') || '').toLowerCase();
    const cspBlocksFrame =
      csp.includes("frame-ancestors 'none'") ||
      csp.includes("frame-ancestors 'self'");
    const iframeLikelyBlocked = Boolean(xfo.includes('DENY') || xfo.includes('SAMEORIGIN') || cspBlocksFrame);

    const html = contentType.includes('html') ? await readBoundedText(upstream) : '';
    const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim();
    const title =
      extractMetaContent(html, 'property', 'og:title') ||
      (titleTag ? decodeHtmlEntities(titleTag) : '') ||
      finalUrl.hostname;
    const rawPoster = extractMetaContent(html, 'property', 'og:image');
    const posterUrl = rawPoster ? resolveCandidateUrl(rawPoster, finalUrl.toString()) : null;

    // Attempt extracting direct playable video / HLS URLs from HTML
    const rawCandidates: Array<string | null> = [
      extractMetaContent(html, 'property', 'og:video:secure_url'),
      extractMetaContent(html, 'property', 'og:video:url'),
      extractMetaContent(html, 'property', 'og:video'),
      extractMetaContent(html, 'name', 'twitter:player:stream'),
    ];

    const videoTagMatch = html.match(/<(?:video|source)[^>]+src=["']([^"']+)["']/i);
    if (videoTagMatch?.[1]) rawCandidates.push(videoTagMatch[1]);

    const inlineMediaRegex = /https?:\\?\/\\?\/[^"'\s<>\\]+\.(?:m3u8|mp4|webm)(?:\?[^"'\s<>\\]*)?/gi;
    const inlineMatches = html.match(inlineMediaRegex) || [];
    for (const m of inlineMatches.slice(0, 6)) {
      rawCandidates.push(m);
    }

    for (const candidate of rawCandidates) {
      if (!candidate) continue;
      const resolved = resolveCandidateUrl(candidate, finalUrl.toString());
      if (!resolved) continue;
      const lower = resolved.split('?')[0].toLowerCase();
      if (lower.endsWith('.m3u8')) {
        res.json({
          originalUrl: parsedUrl.toString(),
          resolvedUrl: resolved,
          provider: 'hls',
          streamType: 'hls',
          videoId: null,
          title,
          posterUrl,
          iframeLikelyBlocked: false,
          note: 'Extracted HLS stream directly from webpage',
        } satisfies ResolvedWatchSource);
        return;
      }
      if (/\.(mp4|webm|mkv|mov|m4v)$/.test(lower)) {
        res.json({
          originalUrl: parsedUrl.toString(),
          resolvedUrl: resolved,
          provider: 'html5',
          streamType: 'html5',
          videoId: null,
          title,
          posterUrl,
          iframeLikelyBlocked: false,
          note: 'Extracted HTML5 video stream directly from webpage',
        } satisfies ResolvedWatchSource);
        return;
      }
    }

    res.json({
      originalUrl: parsedUrl.toString(),
      resolvedUrl: finalUrl.toString(),
      provider: 'webpage',
      streamType: 'webpage',
      videoId: null,
      title,
      posterUrl,
      iframeLikelyBlocked,
      note: iframeLikelyBlocked
        ? 'Site sets frame restrictions — use Open Popout Tab with the synchronized Tap-Together controller if the frame appears blank.'
        : 'Loaded webpage in synchronized viewer with Tap-Together controller.',
    } satisfies ResolvedWatchSource);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to resolve URL',
    });
  }
});

export default router;
