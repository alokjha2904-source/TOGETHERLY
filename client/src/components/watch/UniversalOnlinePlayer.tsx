import React, { useCallback, useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  AlertTriangle,
  ExternalLink,
  Globe,
  Headphones,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Timer,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { FullscreenPartnerCircles } from '../call/FullscreenPartnerCircles';
import { apiRequest } from '../../lib/api';
import { loadYouTubeIframeApi, type YTPlayer } from '../../lib/youtube';
import type { OnlineWatchState } from '../../types';

interface ResolveApiResponse {
  originalUrl: string;
  resolvedUrl: string;
  provider: OnlineWatchState['provider'];
  streamType: OnlineWatchState['streamType'];
  videoId: string | null;
  channelName?: string | null;
  title: string;
  posterUrl: string | null;
  iframeLikelyBlocked: boolean;
  note?: string;
}

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function UniversalOnlinePlayer() {
  const { user } = useAuth();
  const {
    socket,
    onlineState,
    serverClockOffsetMs,
    movieVolume,
    setMovieVolume,
    callVolume,
    setCallVolume,
    call,
  } = useRoom();

  const [urlInput, setUrlInput] = useState(onlineState.sourceUrl || '');
  const [resolving, setResolving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [countdownLeft, setCountdownLeft] = useState<number | null>(null);
  const [ytReady, setYtReady] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const htmlVideoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayer | null>(null);
  const ytLoadedIdRef = useRef<string | null>(null);
  const vimeoIframeRef = useRef<HTMLIFrameElement | null>(null);
  const dmIframeRef = useRef<HTMLIFrameElement | null>(null);
  const suppressSyncUntilRef = useRef<number>(0);

  const emitOnlineSync = useCallback(
    (
      action: 'play' | 'pause' | 'seek' | 'rate' | 'heartbeat' | 'tap-sync' | 'countdown',
      overrides?: { isPlaying?: boolean; currentTime?: number; playbackRate?: number }
    ) => {
      if (!socket || (action !== 'countdown' && action !== 'tap-sync' && Date.now() < suppressSyncUntilRef.current)) {
        return;
      }
      socket.emit('online:sync', {
        isPlaying: overrides?.isPlaying ?? isPlaying,
        currentTime: overrides?.currentTime ?? currentTime,
        playbackRate: overrides?.playbackRate ?? playbackRate,
        action,
      });
    },
    [currentTime, isPlaying, playbackRate, socket]
  );

  const handleLoadUrl = async (e?: React.FormEvent, presetUrl?: string) => {
    e?.preventDefault();
    const target = (presetUrl ?? urlInput).trim();
    if (!target || !socket) return;
    setResolving(true);
    setErrorMsg(null);
    try {
      const resolved = await apiRequest<ResolveApiResponse>('/api/watch/resolve-url', {
        method: 'POST',
        body: JSON.stringify({ url: target }),
      });
      setUrlInput(resolved.originalUrl);
      socket.emit('online:load', resolved);
      void apiRequest('/api/dashboard/watch-log', {
        method: 'POST',
        body: JSON.stringify({
          mode: resolved.provider === 'youtube' ? 'youtube' : 'online',
          title: resolved.title,
          seconds: 0,
          isNewMovie: true,
        }),
      }).catch(() => {});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to resolve URL');
    } finally {
      setResolving(false);
    }
  };

  // ==================== 1. HTML5 + HLS.JS ENGINE ====================
  useEffect(() => {
    const video = htmlVideoRef.current;
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    if (!video || (onlineState.streamType !== 'hls' && onlineState.streamType !== 'html5') || !onlineState.resolvedUrl) {
      return;
    }

    const url = onlineState.resolvedUrl;
    setErrorMsg(null);

    if (onlineState.streamType === 'hls') {
      if (Hls.isSupported()) {
        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
        });
        hlsRef.current = hls;
        hls.loadSource(url);
        hls.attachMedia(video);
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (data.fatal) {
            setErrorMsg('HLS stream encountered a network or CORS restriction from the remote host.');
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = url;
      } else {
        setErrorMsg('Your browser does not support HLS (.m3u8) playback.');
      }
    } else {
      video.src = url;
      video.load();
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [onlineState.resolvedUrl, onlineState.streamType]);

  // Keep HTML5 <video> volume synced with Audio Mixer
  useEffect(() => {
    const v = htmlVideoRef.current;
    if (!v) return;
    v.volume = movieVolume;
    v.muted = muted || movieVolume <= 0.005;
  }, [movieVolume, muted, onlineState.resolvedUrl, onlineState.streamType]);

  // Apply remote sync to HTML5/HLS <video>
  useEffect(() => {
    const v = htmlVideoRef.current;
    if (!v || (onlineState.streamType !== 'hls' && onlineState.streamType !== 'html5') || !onlineState.resolvedUrl) {
      return;
    }
    if (onlineState.updatedBy === user?.id) return;

    suppressSyncUntilRef.current = Date.now() + 700;
    const estNow = Date.now() + serverClockOffsetMs;
    const elapsed = Math.max(0, (estNow - onlineState.serverTimestamp) / 1000);
    const target = onlineState.currentTime + (onlineState.isPlaying ? elapsed * onlineState.playbackRate : 0);

    if (Math.abs(v.playbackRate - onlineState.playbackRate) > 0.01) {
      v.playbackRate = onlineState.playbackRate;
      setPlaybackRate(onlineState.playbackRate);
    }
    if (Math.abs(v.currentTime - target) > 0.6 && Number.isFinite(target)) {
      v.currentTime = Math.max(0, target);
    }
    if (onlineState.isPlaying && v.paused) {
      void v.play().catch(() => {});
    } else if (!onlineState.isPlaying && !v.paused) {
      v.pause();
    }
  }, [onlineState, serverClockOffsetMs, user?.id]);

  // ==================== 2. YOUTUBE EMBED API ENGINE ====================
  useEffect(() => {
    if (onlineState.streamType !== 'embed-api' || onlineState.provider !== 'youtube' || !onlineState.videoId) {
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // Ignore
        }
        ytPlayerRef.current = null;
        ytLoadedIdRef.current = null;
        setYtReady(false);
      }
      return;
    }

    if (ytPlayerRef.current && ytReady) {
      if (ytLoadedIdRef.current !== onlineState.videoId) {
        ytLoadedIdRef.current = onlineState.videoId;
        suppressSyncUntilRef.current = Date.now() + 1000;
        ytPlayerRef.current.loadVideoById(onlineState.videoId, onlineState.currentTime || 0);
      }
      return;
    }

    let active = true;
    loadYouTubeIframeApi()
      .then((YT) => {
        if (!active || !YT || !ytHostRef.current || !onlineState.videoId) return;
        const container = document.createElement('div');
        ytHostRef.current.innerHTML = '';
        ytHostRef.current.appendChild(container);
        ytLoadedIdRef.current = onlineState.videoId;

        ytPlayerRef.current = new YT.Player(container, {
          width: '100%',
          height: '100%',
          videoId: onlineState.videoId,
          playerVars: {
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              if (!active) return;
              setYtReady(true);
              setDuration(ev.target.getDuration() || 0);
              ev.target.setVolume(Math.round(movieVolume * 100));
            },
            onStateChange: (ev) => {
              if (!active) return;
              if (ev.data === 1) {
                setIsPlaying(true);
                setDuration(ev.target.getDuration() || 0);
                emitOnlineSync('play', { isPlaying: true, currentTime: ev.target.getCurrentTime() });
              } else if (ev.data === 2) {
                setIsPlaying(false);
                emitOnlineSync('pause', { isPlaying: false, currentTime: ev.target.getCurrentTime() });
              }
            },
            onPlaybackRateChange: (ev) => {
              setPlaybackRate(ev.data);
              emitOnlineSync('rate', { playbackRate: ev.data });
            },
            onError: () => {
              setErrorMsg('YouTube video unavailable or embedding restricted by uploader.');
            },
          },
        });
      })
      .catch(() => {});

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlineState.provider, onlineState.streamType, onlineState.videoId]);

  useEffect(() => {
    if (!ytPlayerRef.current || !ytReady) return;
    if (muted) ytPlayerRef.current.mute();
    else {
      ytPlayerRef.current.unMute();
      ytPlayerRef.current.setVolume(Math.round(movieVolume * 100));
    }
  }, [movieVolume, muted, ytReady]);

  useEffect(() => {
    const p = ytPlayerRef.current;
    if (!p || !ytReady || onlineState.provider !== 'youtube' || onlineState.updatedBy === user?.id) return;
    suppressSyncUntilRef.current = Date.now() + 900;
    const estNow = Date.now() + serverClockOffsetMs;
    const elapsed = Math.max(0, (estNow - onlineState.serverTimestamp) / 1000);
    const target = onlineState.currentTime + (onlineState.isPlaying ? elapsed * onlineState.playbackRate : 0);

    if (Math.abs(p.getPlaybackRate() - onlineState.playbackRate) > 0.01) {
      p.setPlaybackRate(onlineState.playbackRate);
      setPlaybackRate(onlineState.playbackRate);
    }
    if (Math.abs(p.getCurrentTime() - target) > 0.6 && Number.isFinite(target)) {
      p.seekTo(Math.max(0, target), true);
    }
    const st = p.getPlayerState();
    if (onlineState.isPlaying && st !== 1 && st !== 3) p.playVideo();
    else if (!onlineState.isPlaying && st === 1) p.pauseVideo();
  }, [onlineState, serverClockOffsetMs, user?.id, ytReady]);

  // ==================== 3. VIMEO & DAILYMOTION POSTMESSAGE ENGINE ====================
  const sendVimeoCommand = useCallback((method: string, value?: unknown) => {
    vimeoIframeRef.current?.contentWindow?.postMessage(
      JSON.stringify(value !== undefined ? { method, value } : { method }),
      '*'
    );
  }, []);

  const sendDailymotionCommand = useCallback((command: string, parameters?: unknown[]) => {
    dmIframeRef.current?.contentWindow?.postMessage(
      JSON.stringify(parameters !== undefined ? { command, parameters } : { command }),
      '*'
    );
  }, []);

  useEffect(() => {
    if (onlineState.provider !== 'vimeo' && onlineState.provider !== 'dailymotion') return;

    const onMessage = (event: MessageEvent) => {
      try {
        const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
        if (!data || typeof data !== 'object') return;

        if (onlineState.provider === 'vimeo' && String(event.origin).includes('vimeo.com')) {
          if (data.event === 'ready') {
            ['play', 'pause', 'seeked', 'timeupdate', 'playbackratechange'].forEach((ev) =>
              sendVimeoCommand('addEventListener', ev)
            );
            sendVimeoCommand('setVolume', muted ? 0 : movieVolume);
          } else if (data.event === 'play') {
            setIsPlaying(true);
            emitOnlineSync('play', { isPlaying: true, currentTime: data.data?.seconds ?? currentTime });
          } else if (data.event === 'pause') {
            setIsPlaying(false);
            emitOnlineSync('pause', { isPlaying: false, currentTime: data.data?.seconds ?? currentTime });
          } else if (data.event === 'seeked') {
            const sec = data.data?.seconds ?? 0;
            setCurrentTime(sec);
            emitOnlineSync('seek', { currentTime: sec });
          } else if (data.event === 'timeupdate' && data.data?.seconds !== undefined) {
            setCurrentTime(data.data.seconds);
            if (data.data.duration) setDuration(data.data.duration);
          }
        }

        if (onlineState.provider === 'dailymotion' && String(event.origin).includes('dailymotion.com')) {
          if (data.event === 'apiready') {
            sendDailymotionCommand('volume', [muted ? 0 : movieVolume]);
          } else if (data.event === 'play' || data.event === 'playing') {
            setIsPlaying(true);
            emitOnlineSync('play', { isPlaying: true, currentTime: data.time ?? currentTime });
          } else if (data.event === 'pause') {
            setIsPlaying(false);
            emitOnlineSync('pause', { isPlaying: false, currentTime: data.time ?? currentTime });
          } else if (data.event === 'seeked') {
            const sec = data.time ?? 0;
            setCurrentTime(sec);
            emitOnlineSync('seek', { currentTime: sec });
          } else if (data.event === 'timeupdate' && typeof data.time === 'number') {
            setCurrentTime(data.time);
            if (typeof data.duration === 'number') setDuration(data.duration);
          }
        }
      } catch {
        // Ignore unrelated postMessages
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [
    currentTime,
    emitOnlineSync,
    movieVolume,
    muted,
    onlineState.provider,
    sendDailymotionCommand,
    sendVimeoCommand,
  ]);

  useEffect(() => {
    if (onlineState.provider === 'vimeo') {
      sendVimeoCommand('setVolume', muted ? 0 : movieVolume);
    } else if (onlineState.provider === 'dailymotion') {
      sendDailymotionCommand('volume', [muted ? 0 : movieVolume]);
    }
  }, [movieVolume, muted, onlineState.provider, sendDailymotionCommand, sendVimeoCommand]);

  useEffect(() => {
    if (onlineState.updatedBy === user?.id) return;
    if (onlineState.provider !== 'vimeo' && onlineState.provider !== 'dailymotion') return;
    suppressSyncUntilRef.current = Date.now() + 800;

    const estNow = Date.now() + serverClockOffsetMs;
    const elapsed = Math.max(0, (estNow - onlineState.serverTimestamp) / 1000);
    const target = onlineState.currentTime + (onlineState.isPlaying ? elapsed * onlineState.playbackRate : 0);

    if (onlineState.provider === 'vimeo') {
      if (Math.abs(currentTime - target) > 0.6) sendVimeoCommand('setCurrentTime', target);
      if (onlineState.isPlaying) sendVimeoCommand('play');
      else sendVimeoCommand('pause');
      sendVimeoCommand('setPlaybackRate', onlineState.playbackRate);
    } else {
      if (Math.abs(currentTime - target) > 0.6) sendDailymotionCommand('seek', [target]);
      if (onlineState.isPlaying) sendDailymotionCommand('play');
      else sendDailymotionCommand('pause');
    }
    setIsPlaying(onlineState.isPlaying);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onlineState, serverClockOffsetMs, user?.id]);

  // ==================== 4. SHARED CLOCK FOR WEBPAGE / TWITCH & COUNTDOWN ====================
  useEffect(() => {
    if (onlineState.streamType !== 'webpage' && onlineState.provider !== 'twitch') return;
    setIsPlaying(onlineState.isPlaying);

    const tick = () => {
      const estNow = Date.now() + serverClockOffsetMs;
      const elapsed = onlineState.isPlaying
        ? Math.max(0, (estNow - onlineState.serverTimestamp) / 1000) * (onlineState.playbackRate || 1)
        : 0;
      setCurrentTime(Math.max(0, onlineState.currentTime + elapsed));

      if (onlineState.countdownTargetAt) {
        const diffSec = Math.ceil((onlineState.countdownTargetAt - estNow) / 1000);
        setCountdownLeft(diffSec > 0 ? diffSec : diffSec >= -1 ? 0 : null);
      } else {
        setCountdownLeft(null);
      }
    };

    tick();
    const id = window.setInterval(tick, 250);
    return () => clearInterval(id);
  }, [onlineState, serverClockOffsetMs]);

  // Periodic HTML5 / YouTube heartbeat + watch-time logger
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!onlineState.resolvedUrl) return;
      if (onlineState.streamType === 'hls' || onlineState.streamType === 'html5') {
        const v = htmlVideoRef.current;
        if (v && !v.paused) {
          emitOnlineSync('heartbeat', { isPlaying: true, currentTime: v.currentTime, playbackRate: v.playbackRate });
        }
      } else if (onlineState.provider === 'youtube' && ytPlayerRef.current && ytReady) {
        const cur = ytPlayerRef.current.getCurrentTime();
        setCurrentTime(cur);
        if (ytPlayerRef.current.getPlayerState() === 1) {
          emitOnlineSync('heartbeat', { isPlaying: true, currentTime: cur, playbackRate: ytPlayerRef.current.getPlaybackRate() });
        }
      }
    }, 3000);
    return () => clearInterval(id);
  }, [emitOnlineSync, onlineState.provider, onlineState.resolvedUrl, onlineState.streamType, ytReady]);

  const togglePlayPause = () => {
    if (onlineState.streamType === 'hls' || onlineState.streamType === 'html5') {
      const v = htmlVideoRef.current;
      if (!v) return;
      if (v.paused) void v.play().catch(() => {});
      else v.pause();
      return;
    }
    if (onlineState.provider === 'youtube' && ytPlayerRef.current && ytReady) {
      if (ytPlayerRef.current.getPlayerState() === 1) ytPlayerRef.current.pauseVideo();
      else ytPlayerRef.current.playVideo();
      return;
    }
    if (onlineState.provider === 'vimeo') {
      sendVimeoCommand(isPlaying ? 'pause' : 'play');
      return;
    }
    if (onlineState.provider === 'dailymotion') {
      sendDailymotionCommand(isPlaying ? 'pause' : 'play');
      return;
    }
    const nextPlay = !isPlaying;
    setIsPlaying(nextPlay);
    emitOnlineSync('tap-sync', { isPlaying: nextPlay, currentTime });
  };

  const handleSeek = (sec: number) => {
    const clamped = Math.max(0, sec);
    setCurrentTime(clamped);
    if ((onlineState.streamType === 'hls' || onlineState.streamType === 'html5') && htmlVideoRef.current) {
      htmlVideoRef.current.currentTime = clamped;
      emitOnlineSync('seek', { currentTime: clamped });
    } else if (onlineState.provider === 'youtube' && ytPlayerRef.current && ytReady) {
      ytPlayerRef.current.seekTo(clamped, true);
      emitOnlineSync('seek', { currentTime: clamped });
    } else if (onlineState.provider === 'vimeo') {
      sendVimeoCommand('setCurrentTime', clamped);
      emitOnlineSync('seek', { currentTime: clamped });
    } else if (onlineState.provider === 'dailymotion') {
      sendDailymotionCommand('seek', [clamped]);
      emitOnlineSync('seek', { currentTime: clamped });
    } else {
      emitOnlineSync('tap-sync', { isPlaying, currentTime: clamped });
    }
  };

  const handleSpeed = (rate: number) => {
    setPlaybackRate(rate);
    if (htmlVideoRef.current) htmlVideoRef.current.playbackRate = rate;
    if (ytPlayerRef.current && ytReady) ytPlayerRef.current.setPlaybackRate(rate);
    if (onlineState.provider === 'vimeo') sendVimeoCommand('setPlaybackRate', rate);
    emitOnlineSync('rate', { playbackRate: rate });
  };

  const toggleFullscreen = async () => {
    if (!stageRef.current) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stageRef.current.requestFullscreen();
    } catch {
      // Ignore
    }
  };

  const twitchHost = encodeURIComponent(window.location.hostname || 'localhost');
  const twitchEmbedSrc =
    onlineState.provider === 'twitch'
      ? `https://player.twitch.tv/?${
          onlineState.channelName
            ? `channel=${encodeURIComponent(onlineState.channelName)}`
            : `video=v${onlineState.videoId}`
        }&parent=${twitchHost}&autoplay=false`
      : '';

  return (
    <div className="space-y-4">
      {/* Top Universal URL Loader */}
      <div className="glass-panel rounded-3xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 via-pink-500 to-rose-500 text-white shadow-md">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-romantic text-2xl font-semibold text-rose-950">
                Universal Online &amp; Website Watch Party
              </h2>
              <p className="text-xs text-rose-600">
                Paste any YouTube, Vimeo, Dailymotion, Twitch, HLS (`.m3u8`), `.mp4`/`.mkv`, or any website URL
              </p>
            </div>
          </div>

          {onlineState.provider && onlineState.resolvedUrl && (
            <span className="rounded-full bg-violet-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-violet-700">
              {onlineState.provider} • {onlineState.streamType}
            </span>
          )}
        </div>

        <form onSubmit={(e) => void handleLoadUrl(e)} className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => setUrlInput(e.target.value)}
            placeholder="Paste any website, YouTube, Vimeo, Twitch, .m3u8, or .mp4 link..."
            data-testid="online-url-input"
            className="min-w-[240px] flex-1 rounded-xl border border-rose-200 bg-white/85 px-4 py-2.5 text-sm text-rose-950 focus:border-rose-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={resolving || !urlInput.trim()}
            data-testid="online-url-load-btn"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-500 via-pink-500 to-rose-500 px-5 py-2.5 text-xs font-semibold text-white shadow-md hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {resolving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Tv className="h-4 w-4" />}
            {resolving ? 'Resolving...' : 'Watch Together'}
          </button>
        </form>

        {onlineState.note && (
          <p className="mt-2 text-xs text-rose-700">{onlineState.note}</p>
        )}
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Video / Website Stage */}
      <div
        ref={stageRef}
        className="glass-dark relative overflow-hidden rounded-3xl shadow-2xl fullscreen:flex fullscreen:flex-col fullscreen:justify-between fullscreen:rounded-none fullscreen:bg-black"
      >
        <div className="relative aspect-video w-full flex-1 min-h-0 bg-black">
          {(onlineState.streamType === 'hls' || onlineState.streamType === 'html5') && onlineState.resolvedUrl ? (
            <video
              ref={htmlVideoRef}
              playsInline
              preload="auto"
              onPlay={() => {
                setIsPlaying(true);
                emitOnlineSync('play', { isPlaying: true, currentTime: htmlVideoRef.current?.currentTime || 0 });
              }}
              onPause={() => {
                setIsPlaying(false);
                emitOnlineSync('pause', { isPlaying: false, currentTime: htmlVideoRef.current?.currentTime || 0 });
              }}
              onSeeked={() => {
                const cur = htmlVideoRef.current?.currentTime || 0;
                setCurrentTime(cur);
                emitOnlineSync('seek', { currentTime: cur });
              }}
              onRateChange={() => {
                const r = htmlVideoRef.current?.playbackRate || 1;
                setPlaybackRate(r);
                emitOnlineSync('rate', { playbackRate: r });
              }}
              onTimeUpdate={() => {
                if (htmlVideoRef.current) setCurrentTime(htmlVideoRef.current.currentTime);
              }}
              onLoadedMetadata={() => {
                if (htmlVideoRef.current) {
                  const d = htmlVideoRef.current.duration;
                  setDuration(Number.isFinite(d) ? d : 0);
                }
              }}
              onClick={togglePlayPause}
              onDoubleClick={() => void toggleFullscreen()}
              className="h-full w-full object-contain"
            />
          ) : onlineState.streamType === 'embed-api' && onlineState.provider === 'youtube' ? (
            <div ref={ytHostRef} className="h-full w-full" />
          ) : onlineState.streamType === 'embed-api' && onlineState.provider === 'vimeo' && onlineState.videoId ? (
            <iframe
              ref={vimeoIframeRef}
              src={`https://player.vimeo.com/video/${onlineState.videoId}?api=1`}
              title={onlineState.title || 'Vimeo Player'}
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          ) : onlineState.streamType === 'embed-api' && onlineState.provider === 'dailymotion' && onlineState.videoId ? (
            <iframe
              ref={dmIframeRef}
              src={`https://www.dailymotion.com/embed/video/${onlineState.videoId}?api=postMessage`}
              title={onlineState.title || 'Dailymotion Player'}
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
              className="h-full w-full border-0"
            />
          ) : onlineState.streamType === 'embed-api' && onlineState.provider === 'twitch' ? (
            <iframe
              src={twitchEmbedSrc}
              title={onlineState.title || 'Twitch Stream'}
              allow="autoplay; fullscreen"
              allowFullScreen
              className="h-full w-full border-0"
            />
          ) : onlineState.streamType === 'webpage' && onlineState.resolvedUrl ? (
            <>
              <iframe
                src={onlineState.resolvedUrl}
                title={onlineState.title || 'Shared Website'}
                sandbox="allow-scripts allow-same-origin allow-forms allow-presentation allow-popups"
                allow="autoplay; fullscreen; encrypted-media"
                className="h-full w-full border-0 bg-white"
              />
              {onlineState.iframeLikelyBlocked && (
                <div className="absolute inset-x-3 top-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-rose-950/85 px-4 py-2 text-xs text-white backdrop-blur-md">
                  <span>
                    Site sets frame blocking headers. If blank, open it alongside the synced controller below.
                  </span>
                  <a
                    href={onlineState.resolvedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-500 px-3 py-1 font-semibold text-white hover:bg-rose-400"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Open Site
                  </a>
                </div>
              )}
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center bg-gradient-to-br from-[#2b142d] via-[#21102a] to-[#170c22] p-6 text-center text-white">
              <Globe className="mb-3 h-12 w-12 text-violet-300" />
              <p className="font-romantic text-3xl font-semibold">Watch Any Site or Stream Together</p>
              <p className="mt-1.5 max-w-md text-xs text-rose-200/80">
                Paste YouTube, Vimeo, Dailymotion, Twitch, `.m3u8` HLS streams, direct `.mp4` links, or any web page link above.
              </p>
            </div>
          )}

          {/* Synchronized 3-2-1 Play Together Overlay for Webpages / Twitch */}
          {countdownLeft !== null && (
            <div
              data-testid="countdown-sync-overlay"
              className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/55 backdrop-blur-xs"
            >
              <div className="rounded-3xl bg-gradient-to-r from-rose-500 to-violet-500 px-8 py-5 text-center text-white shadow-2xl">
                <p className="text-xs font-bold uppercase tracking-widest text-rose-100">
                  Synchronized Tap-Together
                </p>
                <p className="mt-1 text-4xl font-extrabold">
                  {countdownLeft > 0 ? countdownLeft : 'TAP PLAY NOW! ❤️'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Synchronized Player & Webpage Tap-Together Bar + Separate Audio Mixer */}
        <div className="flex flex-col gap-2 bg-[#1c0f1d]/95 px-4 py-3 text-white">
          {(onlineState.streamType === 'hls' ||
            onlineState.streamType === 'html5' ||
            onlineState.provider === 'youtube' ||
            onlineState.provider === 'vimeo' ||
            onlineState.provider === 'dailymotion') &&
            onlineState.resolvedUrl && (
              <div className="flex items-center gap-3">
                <span className="w-12 text-right text-xs text-rose-200/80">{formatSec(currentTime)}</span>
                <input
                  type="range"
                  min={0}
                  max={duration || Math.max(100, currentTime + 30)}
                  step={0.5}
                  value={Math.min(currentTime, duration || Math.max(100, currentTime + 30))}
                  onChange={(e) => handleSeek(Number(e.target.value))}
                  className="h-1.5 flex-1 accent-violet-400 cursor-pointer"
                  aria-label="Seek online stream"
                />
                <span className="w-12 text-xs text-rose-200/80">{formatSec(duration)}</span>
              </div>
            )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!onlineState.resolvedUrl}
                onClick={togglePlayPause}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-r from-violet-500 to-rose-500 text-white shadow-md hover:scale-105 disabled:opacity-40 cursor-pointer"
                aria-label={isPlaying ? 'Pause stream' : 'Play stream'}
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
              </button>

              {(onlineState.streamType === 'webpage' || onlineState.provider === 'twitch') && onlineState.resolvedUrl && (
                <div className="flex flex-wrap items-center gap-1.5" data-testid="webpage-tap-sync-bar">
                  <span className="rounded-xl bg-white/10 px-2.5 py-1.5 font-mono text-xs text-rose-100">
                    Sync: {formatSec(currentTime)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleSeek(currentTime - 10)}
                    className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1.5 text-xs hover:bg-white/20 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" /> 10s
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSeek(currentTime + 10)}
                    className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1.5 text-xs hover:bg-white/20 cursor-pointer"
                  >
                    <RotateCw className="h-3 w-3" /> +10s
                  </button>
                  <button
                    type="button"
                    onClick={() => emitOnlineSync('countdown', { isPlaying: true, currentTime })}
                    className="inline-flex items-center gap-1 rounded-xl bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400 cursor-pointer"
                  >
                    <Timer className="h-3.5 w-3.5" /> 3-2-1 Play Together
                  </button>
                  <a
                    href={onlineState.resolvedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-2.5 py-1.5 text-xs text-rose-100 hover:bg-white/20"
                  >
                    <ExternalLink className="h-3 w-3" /> Tab
                  </a>
                </div>
              )}

              {/* Separate Audio Mixer: Stream Audio + Partner Voice Call Audio */}
              <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/10 px-3 py-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className="rounded-lg p-1 text-rose-200 hover:bg-white/10 cursor-pointer"
                    aria-label="Mute stream"
                  >
                    {muted || movieVolume === 0 ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-rose-200">
                    Stream
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={muted ? 0 : movieVolume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setMovieVolume(v);
                      setMuted(v === 0);
                    }}
                    className="w-16 accent-violet-400"
                    aria-label="Stream audio volume"
                  />
                </div>

                <div className="h-4 w-px bg-white/20" />

                <div className="flex items-center gap-1.5">
                  <Headphones className={`h-3.5 w-3.5 ${call.status === 'connected' ? 'text-emerald-400' : 'text-rose-200/70'}`} />
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-rose-200">
                    Call
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={callVolume}
                    onChange={(e) => setCallVolume(Number(e.target.value))}
                    className="w-16 accent-emerald-400"
                    aria-label="Partner voice call volume"
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={playbackRate}
                onChange={(e) => handleSpeed(Number(e.target.value))}
                disabled={!onlineState.resolvedUrl}
                className="rounded-xl bg-white/10 px-2.5 py-1.5 text-xs text-rose-100 focus:outline-none cursor-pointer"
                aria-label="Playback speed"
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                  <option key={r} value={r} className="bg-[#241326] text-white">
                    {r}x speed
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className="rounded-xl p-2 text-rose-200 hover:bg-white/10 cursor-pointer"
                title="Fullscreen theater"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Small Draggable Partner & Self Circular Cameras inside Fullscreen */}
        <FullscreenPartnerCircles containerRef={stageRef} />
      </div>
    </div>
  );
}
