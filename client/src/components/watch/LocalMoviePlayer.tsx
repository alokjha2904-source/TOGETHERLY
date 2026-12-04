import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Film,
  Info,
  Maximize2,
  Pause,
  Play,
  Radio,
  Upload,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { useLocalMovieSync } from '../../lib/webrtc/useLocalMovieSync';
import { apiRequest } from '../../lib/api';

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 MB';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function LocalMoviePlayer() {
  const { user, room } = useAuth();
  const { socket, partnerOnline, localMovieState, serverClockOffsetMs } = useRoom();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [preferredMode, setPreferredMode] = useState<'datachannel' | 'mediastream'>('datachannel');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [showLimitations, setShowLimitations] = useState(false);
  const [fileWarning, setFileWarning] = useState<string | null>(null);
  const loggedNewMovieRef = useRef<string | null>(null);

  const {
    localVideoUrl,
    remoteMediaStream,
    transfer,
    selectLocalMovie,
    emitSyncEvent,
  } = useLocalMovieSync({
    socket,
    userId: user?.id,
    partnerOnline,
    roomId: user?.roomId || room?.id,
    remoteState: localMovieState,
    videoRef,
    serverClockOffsetMs,
  });

  // Attach MediaStream if streaming in Instant Mode, or ensure blob source loads cleanly
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (remoteMediaStream) {
      video.srcObject = remoteMediaStream;
    } else {
      video.srcObject = null;
      if (localVideoUrl) {
        video.load();
      }
    }
  }, [localVideoUrl, remoteMediaStream]);

  // Periodic playback drift check & DB watch-time logger
  useEffect(() => {
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video) return;
      if (!video.paused && localMovieState.fileId) {
        emitSyncEvent('heartbeat');
        if (user?.roomId) {
          void apiRequest('/api/dashboard/watch-log', {
            method: 'POST',
            body: JSON.stringify({
              mode: 'local',
              title: localMovieState.fileName || 'Local Movie',
              seconds: 10,
              isNewMovie: false,
            }),
          }).catch(() => {});
        }
      }
    }, 10000);
    return () => clearInterval(timer);
  }, [emitSyncEvent, localMovieState.fileId, localMovieState.fileName, user?.roomId]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileWarning(null);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext === 'mov') {
      setFileWarning(
        'MOV notice: H.264 MOV files play smoothly in most browsers, while HEVC/H.265 MOV depends on OS/browser decoder support.',
      );
    }

    let chosenMode = preferredMode;
    if (file.size > 600 * 1024 * 1024 && preferredMode === 'datachannel') {
      setFileWarning(
        `Large file (${formatBytes(file.size)}): P2P DataChannel buffers the full file in browser memory before seeking. For files over 600 MB, consider Instant WebRTC Stream mode if memory is tight.`,
      );
    }

    await selectLocalMovie(file, chosenMode);

    if (loggedNewMovieRef.current !== file.name) {
      loggedNewMovieRef.current = file.name;
      void apiRequest('/api/dashboard/watch-log', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'local',
          title: file.name,
          seconds: 0,
          isNewMovie: true,
        }),
      }).catch(() => {});
    }

    e.target.value = '';
  };

  const togglePlayPause = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const handleSeek = (newTime: number) => {
    const video = videoRef.current;
    if (!video || remoteMediaStream) return;
    video.currentTime = newTime;
    setCurrentTime(newTime);
    emitSyncEvent('seek');
  };

  const handleSpeedChange = (rate: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = rate;
    setPlaybackRate(rate);
    emitSyncEvent('rate');
  };

  const toggleFullscreen = async () => {
    if (!playerContainerRef.current) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await playerContainerRef.current.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen failure
    }
  };

  const hasVideoSource = Boolean(localVideoUrl || remoteMediaStream);

  return (
    <div className="space-y-4">
      {/* Top Toolbar */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-pink-500 text-white shadow-md">
            <Film className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-romantic text-2xl font-semibold text-rose-950">
              Local Movie Theater
            </h2>
            <p className="text-xs text-rose-600">
              {localMovieState.fileName
                ? `Now Loaded: ${localMovieState.fileName} (${formatBytes(localMovieState.fileSize)})`
                : 'Select an MP4, WebM, or MOV movie to stream securely P2P to your partner'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-rose-100/70 p-1 text-xs">
            <button
              type="button"
              onClick={() => setPreferredMode('datachannel')}
              className={`rounded-lg px-2.5 py-1 font-medium transition cursor-pointer ${
                preferredMode === 'datachannel'
                  ? 'bg-white text-rose-900 shadow-sm'
                  : 'text-rose-700'
              }`}
              title="Transfers chunked file over WebRTC DataChannel with full seek support"
            >
              P2P File Stream
            </button>
            <button
              type="button"
              onClick={() => setPreferredMode('mediastream')}
              className={`rounded-lg px-2.5 py-1 font-medium transition cursor-pointer ${
                preferredMode === 'mediastream'
                  ? 'bg-white text-rose-900 shadow-sm'
                  : 'text-rose-700'
              }`}
              title="Streams real-time frames via captureStream() for huge multi-GB movies"
            >
              Instant Stream
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".mp4,.webm,.mov,video/mp4,video/webm,video/quicktime"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 px-4 py-2 text-xs font-semibold text-white shadow-md transition hover:opacity-95 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            Choose Movie File
          </button>

          <button
            type="button"
            onClick={() => setShowLimitations((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl bg-white/80 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 cursor-pointer"
          >
            <Info className="h-4 w-4" />
            Limits
          </button>
        </div>
      </div>

      {/* Bandwidth & Browser Limitations Notice */}
      {showLimitations && (
        <div className="glass-panel rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 text-xs text-rose-950">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <p className="font-semibold">Large Video Streaming, Bandwidth & Browser Notes</p>
              <p>
                • <strong>P2P File Stream (WebRTC DataChannel):</strong> Sends 64 KB chunks with flow-control backpressure directly from host to guest. Once received, both partners can scrub/seek anywhere instantly. Best for files under ~500 MB–1 GB depending on available browser RAM.
              </p>
              <p>
                • <strong>Instant Stream (WebRTC MediaStream):</strong> Uses <code>captureStream()</code> to broadcast frames immediately with almost zero RAM overhead — recommended for 2 GB+ HD movies, though upload bandwidth (5–15 Mbps for 1080p) determines guest clarity.
              </p>
              <p>
                • <strong>Formats:</strong> MP4 (H.264/AAC) and WebM (VP8/VP9) work across all modern browsers; MOV works where the browser supports its internal codec.
              </p>
            </div>
          </div>
        </div>
      )}

      {fileWarning && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50/90 px-4 py-2.5 text-xs text-rose-800">
          {fileWarning}
        </div>
      )}

      {/* WebRTC Transfer / Buffering Status */}
      {transfer.phase !== 'idle' && (
        <div className="glass-panel rounded-2xl px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-medium text-rose-900">
              <Radio
                className={`h-4 w-4 ${
                  transfer.phase === 'ready' || transfer.phase === 'streaming'
                    ? 'text-emerald-500'
                    : 'animate-pulse text-rose-500'
                }`}
              />
              <span>{transfer.message}</span>
            </div>
            <div className="flex items-center gap-3 text-rose-600">
              {transfer.mbps > 0 && <span>{transfer.mbps} Mbps</span>}
              {transfer.rttMs !== null && (
                <span className="inline-flex items-center gap-1">
                  <Wifi className="h-3.5 w-3.5" /> {transfer.rttMs} ms
                </span>
              )}
              <span>
                {formatBytes(transfer.bytesTransferred)} / {formatBytes(transfer.totalBytes)}
              </span>
            </div>
          </div>
          {transfer.totalBytes > 0 && (
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-rose-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 transition-all duration-300"
                style={{ width: `${transfer.percent}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Main Video Player Stage */}
      <div
        ref={playerContainerRef}
        className="glass-dark relative overflow-hidden rounded-3xl shadow-2xl"
      >
        <div className="relative aspect-video w-full bg-black">
          <video
            ref={videoRef}
            src={localVideoUrl || undefined}
            preload="auto"
            playsInline
            onPlay={() => {
              setIsPlaying(true);
              emitSyncEvent('play');
            }}
            onPause={() => {
              setIsPlaying(false);
              emitSyncEvent('pause');
            }}
            onSeeked={() => {
              if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
              emitSyncEvent('seek');
            }}
            onTimeUpdate={() => {
              if (videoRef.current) setCurrentTime(videoRef.current.currentTime);
            }}
            onLoadedMetadata={() => {
              if (videoRef.current) {
                const d = videoRef.current.duration;
                setDuration(Number.isFinite(d) ? d : 0);
              }
            }}
            onWaiting={() => setIsBuffering(true)}
            onCanPlay={() => setIsBuffering(false)}
            onError={() => {
              setIsBuffering(false);
              setFileWarning(
                'This video format or codec could not be decoded by your browser. Try MP4 (H.264/AAC) or WebM (VP8/VP9), or switch to Instant Stream mode.',
              );
            }}
            onClick={hasVideoSource ? togglePlayPause : undefined}
            className="h-full w-full object-contain"
          />

          {!hasVideoSource && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-[#2d162c] via-[#23132b] to-[#1a0f24] p-6 text-center text-white">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-rose-500/20 text-rose-300 ring-1 ring-rose-300/30">
                <Film className="h-8 w-8" />
              </div>
              <p className="font-romantic text-3xl font-semibold text-rose-50">
                {localMovieState.fileName
                  ? `Receiving "${localMovieState.fileName}"...`
                  : 'Your Private Cinema Awaits'}
              </p>
              <p className="mt-2 max-w-md text-sm text-rose-200/80">
                {localMovieState.fileName
                  ? 'Streaming encrypted video chunks from your partner over WebRTC...'
                  : 'Pick an MP4, WebM, or MOV movie from your device. Togetherly streams it directly to your partner and synchronizes every pause and seek.'}
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mt-5 inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg hover:opacity-95 cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                Select Movie From Laptop
              </button>
            </div>
          )}

          {isBuffering && hasVideoSource && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
              <div className="rounded-full bg-black/70 px-4 py-2 text-xs font-medium text-rose-100 backdrop-blur-md">
                Buffering synchronized playback...
              </div>
            </div>
          )}
        </div>

        {/* Bottom Custom Synchronized Controls */}
        <div className="flex flex-col gap-2 bg-[#1c0f1d]/95 px-4 py-3 text-white">
          <div className="flex items-center gap-3">
            <span className="w-12 text-right text-xs text-rose-200/80">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              step={0.25}
              value={Math.min(currentTime, duration || 100)}
              disabled={!hasVideoSource || Boolean(remoteMediaStream)}
              onChange={(e) => handleSeek(Number(e.target.value))}
              className="h-1.5 flex-1 accent-rose-500 cursor-pointer disabled:opacity-40"
              aria-label="Seek movie timeline"
            />
            <span className="w-12 text-xs text-rose-200/80">{formatTime(duration)}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!hasVideoSource}
                onClick={togglePlayPause}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-md transition hover:scale-105 disabled:opacity-40 cursor-pointer"
                aria-label={isPlaying ? 'Pause movie' : 'Play movie'}
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextMuted = !muted;
                  setMuted(nextMuted);
                  if (videoRef.current) videoRef.current.muted = nextMuted;
                }}
                className="rounded-xl p-2 text-rose-200 hover:bg-white/10 cursor-pointer"
                aria-label="Mute toggle"
              >
                {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setVolume(v);
                  setMuted(v === 0);
                  if (videoRef.current) {
                    videoRef.current.volume = v;
                    videoRef.current.muted = v === 0;
                  }
                }}
                className="w-20 accent-rose-400"
                aria-label="Movie volume"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={playbackRate}
                onChange={(e) => handleSpeedChange(Number(e.target.value))}
                disabled={!hasVideoSource}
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
      </div>
    </div>
  );
}
