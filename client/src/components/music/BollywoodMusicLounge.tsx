import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Disc3,
  Heart,
  ListMusic,
  Pause,
  Play,
  Plus,
  Radio,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { apiRequest } from '../../lib/api';
import { loadYouTubeIframeApi, type YTPlayer } from '../../lib/youtube';
import type { BollywoodStation, BollywoodTrack } from '../../types';

function formatSec(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

const VIBE_BUTTONS = [
  { emoji: '🎵', label: 'Vibing' },
  { emoji: '❤️‍🔥', label: 'Soulfelt' },
  { emoji: '🌧️', label: 'Rainy Mood' },
  { emoji: '✨', label: 'Magical' },
  { emoji: '🥺', label: 'Missing You' },
];

export function BollywoodMusicLounge() {
  const { user } = useAuth();
  const { socket, musicLounge, loungeVibes, serverClockOffsetMs } = useRoom();

  const [stations, setStations] = useState<BollywoodStation[]>([]);
  const [selectedStationId, setSelectedStationId] = useState('arijit-lofi');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<BollywoodTrack[]>([]);
  const [searching, setSearching] = useState(false);

  const [playerReady, setPlayerReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(240);
  const [embedNotice, setEmbedNotice] = useState<string | null>(null);

  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayer | null>(null);
  const suppressSyncUntilRef = useRef<number>(0);
  const loadedVideoIdRef = useRef<string | null>(null);

  useEffect(() => {
    apiRequest<{ stations: BollywoodStation[] }>('/api/music/stations')
      .then((res) => setStations(res.stations))
      .catch(() => {});
  }, []);

  const currentTrack = musicLounge.currentTrack;

  const emitSync = useCallback(
    (action: 'play' | 'pause' | 'seek' | 'heartbeat', overrides?: { isPlaying?: boolean; currentTime?: number }) => {
      if (!socket || Date.now() < suppressSyncUntilRef.current) return;
      const p = ytPlayerRef.current;
      const cur = overrides?.currentTime ?? (p ? p.getCurrentTime() : currentTime);
      const playing = overrides?.isPlaying ?? (p ? p.getPlayerState() === 1 : isPlaying);
      socket.emit('music-lounge:sync', {
        isPlaying: playing,
        currentTime: cur,
        action,
      });
    },
    [currentTime, isPlaying, socket],
  );

  const playNext = useCallback(() => {
    if (!socket || musicLounge.queue.length === 0) return;
    const [next, ...rest] = musicLounge.queue;
    const updatedQueue = currentTrack ? [...rest, currentTrack] : rest;
    socket.emit('music-lounge:load', {
      stationId: next.stationId || selectedStationId,
      track: next,
      queue: updatedQueue,
      isPlaying: true,
    });
  }, [currentTrack, musicLounge.queue, selectedStationId, socket]);

  const playPrev = useCallback(() => {
    if (!socket || musicLounge.queue.length === 0) return;
    const prevTrack = musicLounge.queue[musicLounge.queue.length - 1];
    const rest = musicLounge.queue.slice(0, -1);
    const updatedQueue = currentTrack ? [currentTrack, ...rest] : rest;
    socket.emit('music-lounge:load', {
      stationId: prevTrack.stationId || selectedStationId,
      track: prevTrack,
      queue: updatedQueue,
      isPlaying: true,
    });
  }, [currentTrack, musicLounge.queue, selectedStationId, socket]);

  // Mount YouTube IFrame player for Music Lounge
  useEffect(() => {
    let active = true;
    loadYouTubeIframeApi()
      .then((YT) => {
        if (!active || !YT || !ytHostRef.current) return;
        const div = document.createElement('div');
        ytHostRef.current.innerHTML = '';
        ytHostRef.current.appendChild(div);

        ytPlayerRef.current = new YT.Player(div, {
          width: '100%',
          height: '100%',
          videoId: currentTrack?.videoId || undefined,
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
              if (currentTrack?.videoId) {
                loadedVideoIdRef.current = currentTrack.videoId;
                setDuration(ev.target.getDuration() || currentTrack.durationSec || 240);
              }
            },
            onStateChange: (ev) => {
              if (!active) return;
              if (ev.data === 1) {
                setIsPlaying(true);
                setDuration(ev.target.getDuration() || currentTrack?.durationSec || 240);
                emitSync('play', { isPlaying: true, currentTime: ev.target.getCurrentTime() });
              } else if (ev.data === 2) {
                setIsPlaying(false);
                emitSync('pause', { isPlaying: false, currentTime: ev.target.getCurrentTime() });
              } else if (ev.data === 0) {
                setIsPlaying(false);
                playNext();
              }
            },
            onError: (ev) => {
              if (ev.data === 101 || ev.data === 150) {
                setEmbedNotice('Track embedding restricted by label on YouTube; try another track or skip next.');
              }
            },
          },
        });
      })
      .catch(() => {
        if (active) setEmbedNotice('YouTube audio stream requires internet connectivity.');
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
    // Initialize once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync incoming musicLounge state
  useEffect(() => {
    const p = ytPlayerRef.current;
    if (!playerReady || !p || !musicLounge.currentTrack?.videoId) return;

    if (loadedVideoIdRef.current !== musicLounge.currentTrack.videoId) {
      loadedVideoIdRef.current = musicLounge.currentTrack.videoId;
      setEmbedNotice(null);
      suppressSyncUntilRef.current = Date.now() + 1200;
      p.loadVideoById(musicLounge.currentTrack.videoId, musicLounge.currentTime || 0);
      setIsPlaying(musicLounge.isPlaying);
      return;
    }

    if (musicLounge.updatedBy === user?.id) return;
    suppressSyncUntilRef.current = Date.now() + 900;
    const estNow = Date.now() + serverClockOffsetMs;
    const elapsed = Math.max(0, (estNow - musicLounge.serverTimestamp) / 1000);
    const target = musicLounge.currentTime + (musicLounge.isPlaying ? elapsed : 0);

    if (Math.abs(p.getCurrentTime() - target) > 1.5 && Number.isFinite(target)) {
      p.seekTo(Math.max(0, target), true);
    }

    const st = p.getPlayerState();
    if (musicLounge.isPlaying && st !== 1 && st !== 3) {
      p.playVideo();
      setIsPlaying(true);
    } else if (!musicLounge.isPlaying && st === 1) {
      p.pauseVideo();
      setIsPlaying(false);
    }
  }, [musicLounge, playerReady, serverClockOffsetMs, user?.id]);

  // Poll progress bar
  useEffect(() => {
    const timer = window.setInterval(() => {
      const p = ytPlayerRef.current;
      if (!p || !playerReady) return;
      try {
        const cur = p.getCurrentTime();
        const dur = p.getDuration();
        if (Number.isFinite(cur)) setCurrentTime(cur);
        if (Number.isFinite(dur) && dur > 0) setDuration(dur);
      } catch {
        // Ignore
      }
    }, 600);
    return () => clearInterval(timer);
  }, [playerReady]);

  const handleStationLoad = (station: BollywoodStation) => {
    setSelectedStationId(station.id);
    if (!socket || station.tracks.length === 0) return;
    socket.emit('music-lounge:load', {
      stationId: station.id,
      track: station.tracks[0],
      queue: station.tracks.slice(1),
      isPlaying: true,
    });
  };

  const handlePlayTrack = (track: BollywoodTrack) => {
    if (!socket) return;
    const activeStation = stations.find((s) => s.id === track.stationId) || stations[0];
    const remaining = (activeStation?.tracks || musicLounge.queue).filter((t) => t.videoId !== track.videoId);
    socket.emit('music-lounge:load', {
      stationId: track.stationId || selectedStationId,
      track,
      queue: remaining,
      isPlaying: true,
    });
  };

  const handleQueueTrack = (track: BollywoodTrack) => {
    if (!socket) return;
    const nextQueue = [...musicLounge.queue.filter((t) => t.videoId !== track.videoId), track];
    socket.emit('music-lounge:queue-update', { queue: nextQueue });
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    try {
      const res = await apiRequest<{ tracks: BollywoodTrack[] }>(
        `/api/music/search?q=${encodeURIComponent(searchQuery)}`,
      );
      setSearchResults(res.tracks);
    } catch {
      // Ignore
    } finally {
      setSearching(false);
    }
  };

  const togglePlayPause = () => {
    const p = ytPlayerRef.current;
    if (!p || !currentTrack) return;
    if (p.getPlayerState() === 1) {
      p.pauseVideo();
      setIsPlaying(false);
      emitSync('pause', { isPlaying: false, currentTime: p.getCurrentTime() });
    } else {
      p.playVideo();
      setIsPlaying(true);
      emitSync('play', { isPlaying: true, currentTime: p.getCurrentTime() });
    }
  };

  const handleSeek = (val: number) => {
    const p = ytPlayerRef.current;
    setCurrentTime(val);
    if (p && currentTrack) {
      p.seekTo(val, true);
      emitSync('seek', { currentTime: val, isPlaying });
    }
  };

  const activeStation = stations.find((s) => s.id === (musicLounge.stationId || selectedStationId)) || stations[0];

  return (
    <div className="space-y-5">
      {/* Now Playing Vinyl Stage */}
      <div className="glass-dark relative overflow-hidden rounded-3xl p-6 text-white shadow-2xl">
        {/* Floating synced vibe emojis */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <AnimatePresence>
            {loungeVibes.map((v, idx) => (
              <motion.div
                key={v.id}
                initial={{ opacity: 0, y: 120, x: `${20 + ((idx * 17) % 60)}%` }}
                animate={{ opacity: [0, 1, 0], y: -40 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 2.8 }}
                className="absolute bottom-6 flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-sm backdrop-blur-md"
              >
                <span>{v.emoji}</span>
                <span className="text-[11px] text-rose-100">{v.fromName}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        <div className="relative z-10 grid grid-cols-1 items-center gap-6 md:grid-cols-12">
          {/* Animated Vinyl + Visualizer */}
          <div className="flex flex-col items-center md:col-span-4">
            <motion.div
              animate={{ rotate: isPlaying ? 360 : 0 }}
              transition={isPlaying ? { duration: 6, repeat: Infinity, ease: 'linear' } : { duration: 0.4 }}
              className="relative flex h-40 w-40 items-center justify-center rounded-full border-4 border-rose-300/30 bg-gradient-to-br from-[#1f0f21] via-[#351737] to-[#1a0d1d] shadow-2xl"
            >
              <div className="absolute inset-3 rounded-full border border-white/10" />
              <div className="absolute inset-7 rounded-full border border-white/10" />
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-violet-500 shadow-inner">
                <Disc3 className="h-7 w-7 text-white" />
              </div>
            </motion.div>

            {/* Equalizer bars */}
            <div className="mt-4 flex h-6 items-end gap-1">
              {[0.5, 0.9, 0.65, 1, 0.7, 0.85, 0.45].map((w, i) => (
                <motion.span
                  key={i}
                  animate={isPlaying ? { height: ['25%', `${Math.round(w * 100)}%`, '30%'] } : { height: '24%' }}
                  transition={isPlaying ? { duration: 0.7 + i * 0.08, repeat: Infinity } : undefined}
                  className="w-1.5 rounded-full bg-gradient-to-t from-rose-500 to-pink-300"
                />
              ))}
            </div>
          </div>

          {/* Track Info, Controls & Hidden/Compact YT Frame */}
          <div className="space-y-4 md:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/25 px-3 py-1 text-[11px] font-semibold text-rose-200 ring-1 ring-rose-400/30">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                Bollywood Music Lounge • Synced
              </span>
              {activeStation && (
                <span className="text-xs text-rose-200/80">{activeStation.name}</span>
              )}
            </div>

            <div>
              <h2 className="font-romantic text-3xl font-bold text-rose-50 sm:text-4xl">
                {currentTrack?.title || 'Select a Bollywood Romantic Song'}
              </h2>
              <p className="mt-0.5 text-sm text-rose-200/85">
                {currentTrack?.artist || 'Choose a station or search below — call audio stays connected!'}
              </p>
            </div>

            {embedNotice && (
              <p className="rounded-xl bg-amber-500/20 px-3 py-2 text-xs text-amber-200">
                {embedNotice}
              </p>
            )}

            {/* Compact visible YT frame for policy compliance */}
            <div className="h-24 w-44 overflow-hidden rounded-2xl border border-white/15 bg-black/50">
              <div ref={ytHostRef} className="h-full w-full" />
            </div>

            {/* Seek bar */}
            <div className="flex items-center gap-3">
              <span className="w-10 text-right text-xs text-rose-200">{formatSec(currentTime)}</span>
              <input
                type="range"
                min={0}
                max={duration || 240}
                step={1}
                value={Math.min(currentTime, duration || 240)}
                onChange={(e) => handleSeek(Number(e.target.value))}
                className="h-1.5 flex-1 accent-rose-500 cursor-pointer"
                aria-label="Music lounge seek"
              />
              <span className="w-10 text-xs text-rose-200">{formatSec(duration)}</span>
            </div>

            {/* Playback & Vibe Reactions */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={playPrev}
                  className="rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20 cursor-pointer"
                  aria-label="Previous song"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={togglePlayPause}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-lg cursor-pointer"
                  aria-label={isPlaying ? 'Pause music lounge' : 'Play music lounge'}
                >
                  {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5 ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={playNext}
                  className="rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20 cursor-pointer"
                  aria-label="Next song"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {VIBE_BUTTONS.map((v) => (
                  <button
                    key={v.emoji}
                    type="button"
                    onClick={() => socket?.emit('music-lounge:vibe', { emoji: v.emoji, label: v.label })}
                    className="rounded-full bg-white/10 px-2.5 py-1 text-xs hover:bg-rose-500/40 cursor-pointer"
                    title={v.label}
                  >
                    {v.emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Search & Curated Bollywood Stations */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel space-y-4 rounded-3xl p-5 lg:col-span-7">
          <form onSubmit={(e) => void handleSearch(e)} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute top-2.5 left-3.5 h-4 w-4 text-rose-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Bollywood songs (Arijit, Kesariya, 90s) or paste YouTube URL..."
                className="w-full rounded-xl border border-rose-200 bg-white/85 py-2 pr-3 pl-10 text-xs text-rose-950 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              {searching ? '...' : 'Find'}
            </button>
          </form>

          {/* Stations Grid */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {stations.map((st) => {
              const active = (musicLounge.stationId || selectedStationId) === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleStationLoad(st)}
                  className={`rounded-2xl p-3.5 text-left transition cursor-pointer ${
                    active
                      ? `bg-gradient-to-r ${st.moodColor} text-white shadow-md`
                      : 'bg-white/80 text-rose-950 ring-1 ring-rose-100 hover:bg-rose-50'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">{st.name}</span>
                    <Sparkles className="h-3.5 w-3.5 opacity-80" />
                  </div>
                  <p className={`mt-1 text-[11px] ${active ? 'text-rose-100' : 'text-rose-600'}`}>
                    {st.subtitle}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Track List (Search Results or Selected Station) */}
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-rose-500">
              {searchResults.length > 0 ? 'Search Results' : `${activeStation?.name || 'Romantic'} Tracks`}
            </p>
            <div className="soft-scrollbar max-h-60 space-y-2 overflow-y-auto pr-1">
              {(searchResults.length > 0 ? searchResults : activeStation?.tracks || []).map((t) => {
                const isCurrent = currentTrack?.videoId === t.videoId;
                return (
                  <div
                    key={t.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl p-2.5 text-xs ${
                      isCurrent ? 'bg-rose-100/90 ring-1 ring-rose-300' : 'bg-white/80 ring-1 ring-rose-100'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-rose-950">{t.title}</p>
                      <p className="truncate text-[11px] text-rose-600">{t.artist}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handlePlayTrack(t)}
                        className="rounded-xl bg-rose-500 px-2.5 py-1.5 text-[11px] font-semibold text-white cursor-pointer"
                      >
                        Play
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQueueTrack(t)}
                        className="rounded-xl bg-white px-2 py-1.5 text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 cursor-pointer"
                        title="Add to shared queue"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Shared Up-Next Music Queue */}
        <div className="glass-panel flex flex-col rounded-3xl p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ListMusic className="h-4 w-4 text-rose-500" />
              <h3 className="font-romantic text-2xl font-semibold text-rose-950">Shared Playlist Queue</h3>
            </div>
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
              {musicLounge.queue.length}
            </span>
          </div>

          <div className="soft-scrollbar flex-1 space-y-2 overflow-y-auto max-h-80 pr-1">
            {musicLounge.queue.length === 0 ? (
              <div className="py-10 text-center text-xs text-rose-600">
                <Heart className="mx-auto mb-2 h-6 w-6 text-rose-400" />
                Queue is empty. Tap + on any song to queue it for both of you!
              </div>
            ) : (
              musicLounge.queue.map((item, idx) => (
                <div
                  key={`${item.videoId}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-white/80 p-2.5 text-xs ring-1 ring-rose-100"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-rose-950">{item.title}</p>
                    <p className="truncate text-[11px] text-rose-600">{item.artist}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handlePlayTrack(item)}
                    className="rounded-xl bg-rose-100 px-2.5 py-1 text-[11px] font-semibold text-rose-800 hover:bg-rose-200 cursor-pointer"
                  >
                    Play Next
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
