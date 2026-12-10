import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Headphones,
  ListMusic,
  Maximize2,
  Pause,
  Play,
  Plus,
  SkipForward,
  Trash2,
  Volume2,
  Youtube,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { FullscreenPartnerCircles } from '../call/FullscreenPartnerCircles';
import { apiRequest } from '../../lib/api';
import { extractYouTubeVideoId, loadYouTubeIframeApi, type YTPlayer } from '../../lib/youtube';
import type { YoutubeQueueItem } from '../../types';

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function YouTubePlayer() {
  const { user } = useAuth();
  const {
    socket,
    youtubeState,
    serverClockOffsetMs,
    movieVolume,
    setMovieVolume,
    callVolume,
    setCallVolume,
    call,
  } = useRoom();

  const [urlInput, setUrlInput] = useState('');
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayer | null>(null);
  const suppressSyncUntilRef = useRef<number>(0);
  const currentLoadedVideoRef = useRef<string | null>(null);

  const emitSync = useCallback(
    (action: 'play' | 'pause' | 'seek' | 'rate' | 'heartbeat', overrides?: { isPlaying?: boolean; currentTime?: number; playbackRate?: number }) => {
      if (!socket || Date.now() < suppressSyncUntilRef.current) return;
      const player = ytPlayerRef.current;
      const time = overrides?.currentTime ?? (player ? player.getCurrentTime() : 0);
      const rate = overrides?.playbackRate ?? (player ? player.getPlaybackRate() : 1);
      const playing = overrides?.isPlaying ?? (player ? player.getPlayerState() === 1 : false);
      socket.emit('youtube:sync', {
        isPlaying: playing,
        currentTime: time,
        playbackRate: rate,
        action,
      });
    },
    [socket],
  );

  const playNextFromQueue = useCallback(() => {
    if (!socket || youtubeState.queue.length === 0) return;
    const [next, ...rest] = youtubeState.queue;
    socket.emit('youtube:queue-update', { queue: rest });
    socket.emit('youtube:load', { videoId: next.videoId, title: next.title });
  }, [socket, youtubeState.queue]);

  // Initialize official YouTube IFrame API player
  useEffect(() => {
    let active = true;
    loadYouTubeIframeApi()
      .then((YT) => {
        if (!active || !YT || !playerHostRef.current) return;
        const container = document.createElement('div');
        playerHostRef.current.innerHTML = '';
        playerHostRef.current.appendChild(container);

        ytPlayerRef.current = new YT.Player(container, {
          width: '100%',
          height: '100%',
          videoId: youtubeState.videoId || undefined,
          playerVars: {
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (ev) => {
              if (!active) return;
              setPlayerReady(true);
              ev.target.setVolume(Math.round(movieVolume * 100));
              if (youtubeState.videoId) {
                currentLoadedVideoRef.current = youtubeState.videoId;
                setDuration(ev.target.getDuration() || 0);
              }
            },
            onStateChange: (ev) => {
              if (!active) return;
              const state = ev.data;
              if (state === 1) {
                setIsPlaying(true);
                setDuration(ev.target.getDuration() || 0);
                emitSync('play', { isPlaying: true, currentTime: ev.target.getCurrentTime() });
              } else if (state === 2) {
                setIsPlaying(false);
                emitSync('pause', { isPlaying: false, currentTime: ev.target.getCurrentTime() });
              } else if (state === 0) {
                setIsPlaying(false);
                playNextFromQueue();
              }
            },
            onPlaybackRateChange: (ev) => {
              setPlaybackRate(ev.data);
              emitSync('rate', { playbackRate: ev.data });
            },
            onError: (ev) => {
              const code = ev.data;
              if (code === 101 || code === 150) {
                setEmbedError(
                  'The video owner has disabled external embedding on YouTube (Error 101/150). Togetherly respects YouTube creator restrictions — please pick another video or skip to the next queued track.',
                );
              } else if (code === 100) {
                setEmbedError('This YouTube video is private or unavailable.');
              } else {
                setEmbedError(`YouTube player reported error code ${code}.`);
              }
            },
          },
        });
      })
      .catch((err) => {
        if (active) {
          setEmbedError(err instanceof Error ? err.message : 'Unable to load YouTube IFrame API');
        }
      });

    return () => {
      active = false;
      try {
        ytPlayerRef.current?.destroy();
      } catch {
        // Ignore
      }
      ytPlayerRef.current = null;
    };
    // Initialize once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Apply remote YouTube video loads & playback sync
  useEffect(() => {
    const player = ytPlayerRef.current;
    if (!playerReady || !player || !youtubeState.videoId) return;

    if (currentLoadedVideoRef.current !== youtubeState.videoId) {
      currentLoadedVideoRef.current = youtubeState.videoId;
      setEmbedError(null);
      suppressSyncUntilRef.current = Date.now() + 1200;
      player.loadVideoById(youtubeState.videoId, youtubeState.currentTime || 0);
      return;
    }

    if (youtubeState.updatedBy === user?.id) return;

    suppressSyncUntilRef.current = Date.now() + 900;
    const estServerNow = Date.now() + serverClockOffsetMs;
    const elapsed = Math.max(0, (estServerNow - youtubeState.serverTimestamp) / 1000);
    const target = youtubeState.currentTime + (youtubeState.isPlaying ? elapsed * youtubeState.playbackRate : 0);

    if (Math.abs(player.getPlaybackRate() - youtubeState.playbackRate) > 0.05) {
      player.setPlaybackRate(youtubeState.playbackRate);
      setPlaybackRate(youtubeState.playbackRate);
    }

    const current = player.getCurrentTime();
    if (Math.abs(current - target) > 1.3 && Number.isFinite(target)) {
      player.seekTo(Math.max(0, target), true);
    }

    const pState = player.getPlayerState();
    if (youtubeState.isPlaying && pState !== 1 && pState !== 3) {
      player.playVideo();
    } else if (!youtubeState.isPlaying && pState === 1) {
      player.pauseVideo();
    }
  }, [playerReady, serverClockOffsetMs, user?.id, youtubeState]);

  useEffect(() => {
    if (playerReady && ytPlayerRef.current) {
      ytPlayerRef.current.setVolume(Math.round(movieVolume * 100));
    }
  }, [movieVolume, playerReady]);

  // Poll UI clock & periodic watch log
  useEffect(() => {
    const timer = window.setInterval(() => {
      const player = ytPlayerRef.current;
      if (!player || !playerReady) return;
      try {
        const cur = player.getCurrentTime();
        const dur = player.getDuration();
        if (Number.isFinite(cur)) setCurrentTime(cur);
        if (Number.isFinite(dur) && dur > 0) setDuration(dur);
      } catch {
        // Ignore while uninitialized
      }
    }, 500);

    const logTimer = window.setInterval(() => {
      const player = ytPlayerRef.current;
      if (!player || !playerReady || !youtubeState.videoId) return;
      if (player.getPlayerState() === 1 && user?.roomId) {
        void apiRequest('/api/dashboard/watch-log', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'youtube',
            title: youtubeState.title || youtubeState.videoId,
            seconds: 10,
            isNewMovie: false,
          }),
        }).catch(() => {});
      }
    }, 10000);

    return () => {
      clearInterval(timer);
      clearInterval(logTimer);
    };
  }, [playerReady, user?.roomId, youtubeState.title, youtubeState.videoId]);

  const fetchMetaAndSubmit = async (action: 'play' | 'queue') => {
    const videoId = extractYouTubeVideoId(urlInput);
    if (!videoId) {
      setEmbedError('Please paste a valid YouTube link or 11-character video ID.');
      return;
    }

    setEmbedError(null);
    setLoadingMeta(true);
    try {
      const meta = await apiRequest<{ videoId: string; title: string; thumbnailUrl: string }>(
        `/api/youtube/meta?videoId=${encodeURIComponent(videoId)}`,
      );

      if (action === 'play') {
        socket?.emit('youtube:load', { videoId: meta.videoId, title: meta.title });
        void apiRequest('/api/dashboard/watch-log', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'youtube',
            title: meta.title,
            seconds: 0,
            isNewMovie: true,
          }),
        }).catch(() => {});
      } else {
        const nextQueue: YoutubeQueueItem[] = [
          ...youtubeState.queue,
          {
            videoId: meta.videoId,
            title: meta.title,
            thumbnailUrl: meta.thumbnailUrl,
            addedBy: user?.displayName,
          },
        ];
        socket?.emit('youtube:queue-update', { queue: nextQueue });
      }
      setUrlInput('');
    } catch (err) {
      setEmbedError(err instanceof Error ? err.message : 'Unable to load YouTube video');
    } finally {
      setLoadingMeta(false);
    }
  };

  const removeFromQueue = (idx: number) => {
    const next = youtubeState.queue.filter((_, i) => i !== idx);
    socket?.emit('youtube:queue-update', { queue: next });
  };

  const togglePlay = () => {
    const player = ytPlayerRef.current;
    if (!player || !youtubeState.videoId) return;
    if (player.getPlayerState() === 1) {
      player.pauseVideo();
      setIsPlaying(false);
      emitSync('pause', { isPlaying: false, currentTime: player.getCurrentTime() });
    } else {
      player.playVideo();
      setIsPlaying(true);
      emitSync('play', { isPlaying: true, currentTime: player.getCurrentTime() });
    }
  };

  const handleSeek = (t: number) => {
    const player = ytPlayerRef.current;
    if (!player || !youtubeState.videoId) return;
    player.seekTo(t, true);
    setCurrentTime(t);
    emitSync('seek', { currentTime: t, isPlaying });
  };

  const toggleFullscreen = async () => {
    if (!playerContainerRef.current) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await playerContainerRef.current.requestFullscreen();
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-4">
      {/* YouTube URL Composer */}
      <div className="glass-panel rounded-3xl p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-red-500 text-white shadow-md">
              <Youtube className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-romantic text-2xl font-semibold text-rose-950">
                YouTube Watch Party
              </h2>
              <p className="text-xs text-rose-600 truncate max-w-[260px]">
                {youtubeState.title || 'Paste any YouTube URL to watch in sync'}
              </p>
            </div>
          </div>

          <div className="flex flex-1 flex-wrap items-center gap-2">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://www.youtube.com/watch?v=..."
              className="min-w-[200px] flex-1 rounded-xl border border-rose-200 bg-white/85 px-3.5 py-2 text-sm text-rose-950 placeholder:text-rose-400 focus:border-rose-400 focus:outline-none"
            />
            <button
              type="button"
              disabled={loadingMeta}
              onClick={() => void fetchMetaAndSubmit('play')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-2 text-xs font-semibold text-white shadow-md hover:opacity-95 disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5" />
              Watch Now
            </button>
            <button
              type="button"
              disabled={loadingMeta}
              onClick={() => void fetchMetaAndSubmit('queue')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white/85 px-3.5 py-2 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Queue
            </button>
          </div>
        </div>
      </div>

      {embedError && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="flex-1">
            <p>{embedError}</p>
            {youtubeState.queue.length > 0 && (
              <button
                type="button"
                onClick={playNextFromQueue}
                className="mt-2 inline-flex items-center gap-1 rounded-lg bg-amber-600 px-3 py-1 font-semibold text-white cursor-pointer"
              >
                <SkipForward className="h-3.5 w-3.5" /> Skip to Next Queued Video
              </button>
            )}
          </div>
        </div>
      )}

      {/* Player + Queue */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
        <div
          ref={playerContainerRef}
          className="glass-dark relative overflow-hidden rounded-3xl xl:col-span-3 fullscreen:flex fullscreen:flex-col fullscreen:justify-between fullscreen:rounded-none fullscreen:bg-black"
        >
          <div className="relative aspect-video w-full flex-1 min-h-0 bg-black">
            <div ref={playerHostRef} className="h-full w-full" />
            {!youtubeState.videoId && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-[#2b1529] via-[#211229] to-[#1a0f22] p-6 text-center text-white">
                <Youtube className="mb-3 h-12 w-12 text-rose-400" />
                <p className="font-romantic text-3xl font-semibold">YouTube Together</p>
                <p className="mt-2 max-w-md text-sm text-rose-200/80">
                  Paste a YouTube link above to start watching music videos, vlogs, or trailers together in real-time sync.
                </p>
              </div>
            )}
          </div>

          {/* Shared Playback Bar */}
          <div className="flex flex-col gap-2 bg-[#1c0f1d] px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <span className="w-10 text-right text-xs text-rose-200">{formatSec(currentTime)}</span>
              <input
                type="range"
                min={0}
                max={duration || 100}
                step={1}
                value={Math.min(currentTime, duration || 100)}
                disabled={!youtubeState.videoId}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="h-1.5 flex-1 accent-rose-500 cursor-pointer"
                aria-label="YouTube timeline seek"
              />
              <span className="w-10 text-xs text-rose-200">{formatSec(duration)}</span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  disabled={!youtubeState.videoId}
                  onClick={togglePlay}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-sm disabled:opacity-40 cursor-pointer"
                  aria-label={isPlaying ? 'Pause YouTube' : 'Play YouTube'}
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
                </button>
                <button
                  type="button"
                  disabled={youtubeState.queue.length === 0}
                  onClick={playNextFromQueue}
                  className="inline-flex items-center gap-1 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-rose-100 hover:bg-white/20 disabled:opacity-40 cursor-pointer"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                  Next
                </button>

                {/* Audio Mixer */}
                <div className="flex flex-wrap items-center gap-2.5 rounded-2xl bg-white/10 px-3 py-1">
                  <div className="flex items-center gap-1">
                    <Volume2 className="h-3.5 w-3.5 text-rose-200" />
                    <span className="text-[10px] font-semibold uppercase text-rose-200">Video</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={movieVolume}
                      onChange={(e) => setMovieVolume(Number(e.target.value))}
                      className="w-14 accent-rose-400"
                      aria-label="YouTube video volume"
                    />
                  </div>
                  <div className="h-3.5 w-px bg-white/20" />
                  <div className="flex items-center gap-1">
                    <Headphones className={`h-3.5 w-3.5 ${call.status === 'connected' ? 'text-emerald-400' : 'text-rose-200/70'}`} />
                    <span className="text-[10px] font-semibold uppercase text-rose-200">Call</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={callVolume}
                      onChange={(e) => setCallVolume(Number(e.target.value))}
                      className="w-14 accent-emerald-400"
                      aria-label="Partner call audio volume"
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={playbackRate}
                  disabled={!youtubeState.videoId}
                  onChange={(e) => {
                    const r = Number(e.target.value);
                    setPlaybackRate(r);
                    ytPlayerRef.current?.setPlaybackRate(r);
                    emitSync('rate', { playbackRate: r });
                  }}
                  className="rounded-xl bg-white/10 px-2.5 py-1.5 text-xs text-rose-100 focus:outline-none cursor-pointer"
                  aria-label="YouTube playback speed"
                >
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
                    <option key={r} value={r} className="bg-[#241326] text-white">
                      {r}x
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

          <FullscreenPartnerCircles containerRef={playerContainerRef} />
        </div>

        {/* Shared Next Queue */}
        <div className="glass-panel flex flex-col rounded-3xl p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ListMusic className="h-4 w-4 text-rose-500" />
              <h3 className="font-romantic text-xl font-semibold text-rose-950">Up Next Queue</h3>
            </div>
            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
              {youtubeState.queue.length}
            </span>
          </div>

          {youtubeState.queue.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-8 text-center text-xs text-rose-500">
              Queue is empty. Paste a YouTube link and click <strong>Queue</strong> to line up videos together.
            </div>
          ) : (
            <div className="soft-scrollbar flex-1 space-y-2 overflow-y-auto pr-1">
              {youtubeState.queue.map((item, idx) => (
                <div
                  key={`${item.videoId}-${idx}`}
                  className="flex items-center gap-2.5 rounded-2xl bg-white/80 p-2 ring-1 ring-rose-100"
                >
                  <img
                    src={item.thumbnailUrl || `https://i.ytimg.com/vi/${item.videoId}/default.jpg`}
                    alt={item.title}
                    className="h-11 w-16 rounded-lg object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-rose-950">{item.title}</p>
                    {item.addedBy && (
                      <p className="text-[10px] text-rose-500">Added by {item.addedBy}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const nextQueue = youtubeState.queue.filter((_, i) => i !== idx);
                      socket?.emit('youtube:queue-update', { queue: nextQueue });
                      socket?.emit('youtube:load', { videoId: item.videoId, title: item.title });
                    }}
                    className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    title="Play now"
                  >
                    <Play className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromQueue(idx)}
                    className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-100 hover:text-rose-700 cursor-pointer"
                    title="Remove"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
