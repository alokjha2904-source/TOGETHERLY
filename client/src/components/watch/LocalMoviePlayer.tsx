import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Captions,
  Film,
  Headphones,
  Info,
  Maximize2,
  Pause,
  Play,
  Radio,
  Upload,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { useLocalMovieSync, type LocalStreamMode } from '../../lib/webrtc/useLocalMovieSync';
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
  const {
    socket,
    partnerOnline,
    localMovieState,
    serverClockOffsetMs,
    movieVolume,
    setMovieVolume,
    callVolume,
    setCallVolume,
    call,
  } = useRoom();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const partnerCopyInputRef = useRef<HTMLInputElement | null>(null);
  const subtitleInputRef = useRef<HTMLInputElement | null>(null);

  const [preferredMode, setPreferredMode] = useState<LocalStreamMode>('datachannel');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [muted, setMuted] = useState(false);
  const [subtitlesEnabled, setSubtitlesEnabled] = useState(true);
  const [dragActive, setDragActive] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [showLimitations, setShowLimitations] = useState(false);
  const [fileWarning, setFileWarning] = useState<string | null>(null);
  const loggedNewMovieRef = useRef<string | null>(null);

  const {
    localVideoUrl,
    remoteMediaStream,
    subtitleUrl,
    subtitleName,
    transfer,
    selectLocalMovie,
    loadPartnerLocalCopy,
    loadSubtitles,
    clearSubtitles,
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

  // Sync <video> speaker volume with shared Audio Mixer state
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = movieVolume;
    video.muted = muted || movieVolume <= 0.005;
  }, [movieVolume, muted, localVideoUrl, remoteMediaStream]);

  // Toggle HTML5 <track> cue visibility cleanly
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !video.textTracks || video.textTracks.length === 0) return;
    for (let i = 0; i < video.textTracks.length; i++) {
      video.textTracks[i].mode = subtitlesEnabled && subtitleUrl ? 'showing' : 'hidden';
    }
  }, [subtitleUrl, subtitlesEnabled]);

  // Attach MediaStream only when active; never call redundant video.load() on blob URLs (hurts >4GB playback)
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (remoteMediaStream) {
      video.srcObject = remoteMediaStream;
    } else if (video.srcObject) {
      video.srcObject = null;
    }
  }, [remoteMediaStream]);

  // Periodic playback drift check & DB watch-time logger (faster 3s heartbeat for Dual-File Instant Sync)
  useEffect(() => {
    const intervalMs = localMovieState.streamMode === 'dualfile' ? 3000 : 10000;
    const tickSec = intervalMs / 1000;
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
              seconds: tickSec,
              isNewMovie: false,
            }),
          }).catch(() => {});
        }
      }
    }, intervalMs);
    return () => clearInterval(timer);
  }, [emitSyncEvent, localMovieState.fileId, localMovieState.fileName, localMovieState.streamMode, user?.roomId]);

  const processSelectedVideoFile = async (file: File) => {
    setFileWarning(null);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';

    let chosenMode = preferredMode;
    if (file.size > 1.2 * 1024 * 1024 * 1024 && preferredMode === 'datachannel') {
      chosenMode = 'mediastream';
      setPreferredMode('mediastream');
      setFileWarning(
        `Large file (${formatBytes(file.size)}) loaded via Zero-RAM Stream (${ext.toUpperCase() || 'video'}). Press Play to broadcast live — or switch to Dual-File Sync if both partners have this file.${
          ext === 'mkv' || ext === 'mov'
            ? ' Note: if browser audio/codec fails (e.g. HEVC/AC3 MKV), convert/remux audio to AAC or use Chrome/Edge hardware decoding.'
            : ''
        }`,
      );
    } else if (ext === 'mov' || ext === 'mkv') {
      setFileWarning(
        `${ext.toUpperCase()} notice: Video tracks (H.264/VP9) play directly at zero RAM via URL.createObjectURL(). If audio uses AC3/DTS, browser codecs may require AAC audio or Dual-File playback.`,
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
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    void processSelectedVideoFile(file);
  };

  const handleStageDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (ext === 'srt' || ext === 'vtt') {
      void loadSubtitles(file).then(() => setSubtitlesEnabled(true)).catch(() => {});
      return;
    }
    if (localMovieState.fileName && localMovieState.streamMode === 'dualfile' && !localVideoUrl) {
      setFileWarning(null);
      loadPartnerLocalCopy(file);
      return;
    }
    void processSelectedVideoFile(file);
  };

  const handlePartnerCopyChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileWarning(null);
    loadPartnerLocalCopy(file);
    e.target.value = '';
  };

  const handleSubtitleChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await loadSubtitles(file);
      setSubtitlesEnabled(true);
    } catch {
      setFileWarning('Could not parse subtitle file. Please select a valid .srt or .vtt file.');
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
                : 'Select an MP4, MKV, WebM, or MOV movie (supports 10GB–15GB+ zero-RAM playback + SRT/VTT)'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap rounded-xl bg-rose-100/70 p-1 text-xs">
            <button
              type="button"
              onClick={() => setPreferredMode('datachannel')}
              className={`rounded-lg px-2.5 py-1 font-medium transition cursor-pointer ${
                preferredMode === 'datachannel'
                  ? 'bg-white text-rose-900 shadow-sm'
                  : 'text-rose-700'
              }`}
              title="Chunked file.slice() WebRTC DataChannel with flow control & seeking"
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
              title="Zero-RAM captureStream() over WebRTC for 10GB–15GB+ movies"
            >
              Zero-RAM Stream (15GB+)
            </button>
            <button
              type="button"
              onClick={() => setPreferredMode('dualfile')}
              data-testid="mode-dualfile-btn"
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition cursor-pointer ${
                preferredMode === 'dualfile'
                  ? 'bg-white text-rose-900 shadow-sm'
                  : 'text-rose-700'
              }`}
              title="Both partners load their own local copy for <50ms sync & zero upload"
            >
              <Users className="h-3 w-3" /> Dual-File Sync
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,video/mp4,video/webm,video/quicktime,video/x-matroska,video/matroska,.mp4,.mkv,.webm,.mov,.m4v,.avi,.ts,.m2ts,.mpg,.mpeg,.flv,.wmv,*/*"
            onChange={handleFileChange}
            className="sr-only"
          />

          <input
            ref={partnerCopyInputRef}
            type="file"
            accept="video/*,video/mp4,video/webm,video/quicktime,video/x-matroska,video/matroska,.mp4,.mkv,.webm,.mov,.m4v,.avi,.ts,.m2ts,.mpg,.mpeg,.flv,.wmv,*/*"
            onChange={handlePartnerCopyChange}
            className="sr-only"
          />

          <input
            ref={subtitleInputRef}
            type="file"
            accept=".srt,.vtt,text/vtt,application/x-subrip"
            onChange={(e) => void handleSubtitleChange(e)}
            className="sr-only"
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
            onClick={() => subtitleInputRef.current?.click()}
            data-testid="choose-subtitle-btn"
            className="inline-flex items-center gap-1.5 rounded-xl bg-white/85 px-3 py-2 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 cursor-pointer"
          >
            <Captions className="h-4 w-4" />
            {subtitleName ? `Sub: ${subtitleName.slice(0, 14)}` : 'SRT / VTT'}
          </button>

          {subtitleUrl && (
            <button
              type="button"
              onClick={clearSubtitles}
              className="rounded-xl bg-white/80 p-2 text-rose-500 ring-1 ring-rose-200 hover:bg-rose-50 cursor-pointer"
              title="Remove subtitles"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowLimitations((v) => !v)}
            className="inline-flex items-center gap-1 rounded-xl bg-white/80 px-3 py-2 text-xs font-medium text-rose-700 ring-1 ring-rose-200 hover:bg-rose-50 cursor-pointer"
          >
            <Info className="h-4 w-4" />
            Info
          </button>
        </div>
      </div>

      {/* Zero-RAM & Format Info Notice */}
      {showLimitations && (
        <div className="glass-panel rounded-2xl border border-amber-200/80 bg-amber-50/70 p-4 text-xs text-rose-950">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="space-y-1">
              <p className="font-semibold">Zero-RAM 15GB+ Streaming, Dual-File Sync & Formats</p>
              <p>
                • <strong>Zero-RAM Stream (15GB+):</strong> Uses <code>URL.createObjectURL(file)</code> for &lt;1s local start and <code>captureStream()</code> directly over WebRTC without ever buffering the whole movie into RAM or uploading to any server.
              </p>
              <p>
                • <strong>Dual-File Instant Sync:</strong> If both partners already downloaded the file, each selects their own local copy and TOGETHERLY syncs Play, Pause, Seek & Speed over Socket.IO with &lt;50ms drift and zero upload bandwidth.
              </p>
              <p>
                • <strong>P2P File Stream:</strong> Transfers <code>file.slice()</code> chunks over WebRTC DataChannel with <code>bufferedAmountLowThreshold</code> backpressure for seamless seeking on smaller movies (&le;1.2 GB).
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

      {/* Main Video Player Stage (supports Drag & Drop for 15GB+ files & .SRT subtitles) */}
      <div
        ref={playerContainerRef}
        onDragOver={(e) => {
          e.preventDefault();
          if (!dragActive) setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleStageDrop}
        className={`glass-dark relative overflow-hidden rounded-3xl shadow-2xl ${
          dragActive ? 'ring-4 ring-rose-400' : ''
        }`}
      >
        <div className="relative aspect-video w-full bg-black">
          <video
            ref={videoRef}
            src={localVideoUrl || undefined}
            preload="metadata"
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
            onError={(ev) => {
              setIsBuffering(false);
              const err = ev.currentTarget.error;
              setFileWarning(
                `Browser failed to decode "${localMovieState.fileName || 'this file'}" (code ${err?.code ?? '?'}). Large HEVC/H.265 or AC3/DTS .mkv files often need Edge (with HEVC extension), Chrome H.264 MP4, or MP4/AAC audio. You can also try Dual-File Sync.`,
              );
            }}
            onClick={hasVideoSource ? togglePlayPause : undefined}
            className="h-full w-full object-contain"
          >
            {subtitleUrl && (
              <track
                key={subtitleUrl}
                kind="subtitles"
                label={subtitleName || 'Subtitles'}
                src={subtitleUrl}
                default={subtitlesEnabled}
              />
            )}
          </video>

          {!hasVideoSource && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-br from-[#2d162c] via-[#23132b] to-[#1a0f24] p-6 text-center text-white">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-rose-500/20 text-rose-300 ring-1 ring-rose-300/30">
                <Film className="h-8 w-8" />
              </div>
              <p className="font-romantic text-3xl font-semibold text-rose-50">
                {localMovieState.fileName
                  ? localMovieState.streamMode === 'dualfile'
                    ? `Partner Loaded "${localMovieState.fileName}"`
                    : `Receiving "${localMovieState.fileName}"...`
                  : 'Your Private Cinema Awaits'}
              </p>
              <p className="mt-2 max-w-md text-sm text-rose-200/80">
                {localMovieState.fileName
                  ? localMovieState.streamMode === 'dualfile'
                    ? `Dual-File Sync (${formatBytes(localMovieState.fileSize)}) — Select your matching local file below for instant <50ms sync with zero upload bandwidth!`
                    : 'Streaming encrypted video directly from your partner over WebRTC...'
                  : 'Pick a local MP4, MKV, WebM, or MOV movie (even 15GB+ files!) with optional .SRT/.VTT subtitles.'}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {localMovieState.fileName && localMovieState.streamMode === 'dualfile' ? (
                  <button
                    type="button"
                    onClick={() => partnerCopyInputRef.current?.click()}
                    data-testid="pick-partner-copy-btn"
                    className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-500 to-rose-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg hover:opacity-95 cursor-pointer"
                  >
                    <Users className="h-4 w-4" />
                    Pick My Local Copy
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg hover:opacity-95 cursor-pointer"
                  >
                    <Upload className="h-4 w-4" />
                    Select Movie From Device
                  </button>
                )}
              </div>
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
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={!hasVideoSource}
                onClick={togglePlayPause}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-md transition hover:scale-105 disabled:opacity-40 cursor-pointer"
                aria-label={isPlaying ? 'Pause movie' : 'Play movie'}
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
              </button>

              {/* Separate Audio Mixer: Movie Audio + Partner Voice Call Audio */}
              <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white/10 px-3 py-1.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMuted((m) => !m)}
                    className="rounded-lg p-1 text-rose-200 hover:bg-white/10 cursor-pointer"
                    aria-label="Mute movie"
                    title="Movie Audio"
                  >
                    {muted || movieVolume === 0 ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                  </button>
                  <span className="text-[10px] font-semibold uppercase tracking-wide text-rose-200">
                    Movie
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
                    className="w-16 accent-rose-400"
                    aria-label="Movie audio volume"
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
              {subtitleUrl && (
                <button
                  type="button"
                  onClick={() => setSubtitlesEnabled((s) => !s)}
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    subtitlesEnabled ? 'bg-rose-500 text-white' : 'bg-white/10 text-rose-200'
                  }`}
                  title="Toggle Subtitles"
                >
                  <Captions className="h-3.5 w-3.5" /> CC
                </button>
              )}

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
