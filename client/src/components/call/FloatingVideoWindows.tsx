import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Camera,
  CameraOff,
  Film,
  Headphones,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
  PictureInPicture2,
  RefreshCw,
  SlidersHorizontal,
  Video,
  Wifi,
} from 'lucide-react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { withAuthUrl } from '../../lib/api';

function AvatarCircle({
  name,
  avatarUrl,
  speaking,
  size = 'h-9 w-9',
}: {
  name: string;
  avatarUrl?: string | null;
  speaking?: boolean;
  size?: string;
}) {
  return (
    <div
      className={`relative flex ${size} items-center justify-center rounded-full border-2 border-white shadow-sm overflow-hidden transition ${
        speaking ? 'ring-2 ring-emerald-400 ring-offset-1' : ''
      } bg-gradient-to-br from-rose-400 to-violet-500 text-xs font-bold text-white`}
    >
      {avatarUrl ? (
        <img src={withAuthUrl(avatarUrl)} alt={name} className="h-full w-full object-cover" />
      ) : (
        <span>{name.slice(0, 1).toUpperCase()}</span>
      )}
    </div>
  );
}

function AudioWaveBars({ level }: { level: number }) {
  const weights = [0.55, 1.0, 0.75, 0.45];
  return (
    <div className="flex h-4 items-end gap-0.5" aria-label="Live audio wave">
      {weights.map((w, i) => {
        const pct = Math.max(22, Math.min(100, Math.round((0.18 + level * w) * 100)));
        return (
          <span
            key={i}
            className="w-1 rounded-full bg-gradient-to-t from-rose-500 to-pink-400 transition-all duration-100"
            style={{ height: `${pct}%` }}
          />
        );
      })}
    </div>
  );
}

function VideoFeed({
  stream,
  isRemote,
  mirror,
  label,
  cameraOn,
  micOn,
  avatarUrl,
  onTogglePip,
  onFullscreen,
}: {
  stream: MediaStream | null;
  isRemote?: boolean;
  mirror?: boolean;
  label: string;
  cameraOn: boolean;
  micOn: boolean;
  avatarUrl?: string | null;
  onTogglePip?: (el: HTMLVideoElement | null) => void;
  onFullscreen?: (el: HTMLDivElement | null) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      if (stream) void videoRef.current.play().catch(() => {});
    }
  }, [stream]);

  return (
    <div
      ref={containerRef}
      className="group relative aspect-video w-40 overflow-hidden rounded-2xl border border-white/75 bg-gradient-to-br from-rose-950/90 via-purple-950/85 to-rose-900/90 shadow-xl sm:w-52"
    >
      {/* Muted on <video> because RoomProvider plays remote audio persistently across all tabs/states */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        data-remote-call-video={isRemote ? 'true' : undefined}
        className={`h-full w-full object-cover transition-opacity duration-300 ${
          mirror ? '-scale-x-100' : ''
        } ${stream && cameraOn ? 'opacity-100' : 'opacity-0'}`}
      />

      {(!stream || !cameraOn) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-rose-100/20 to-violet-200/20 text-white">
          <AvatarCircle name={label} avatarUrl={avatarUrl} size="h-11 w-11" />
          <span className="text-[11px] font-medium text-rose-100/90">
            {stream ? 'Camera paused' : 'Camera off'}
          </span>
        </div>
      )}

      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between">
        <span className="rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-md">
          {label}
        </span>
        <div className="flex items-center gap-1">
          {onTogglePip && stream && (
            <button
              onClick={() => onTogglePip(videoRef.current)}
              className="rounded-full bg-black/45 p-1 text-white opacity-0 transition group-hover:opacity-100 hover:bg-rose-500 cursor-pointer"
              title="Browser Picture-in-Picture"
            >
              <PictureInPicture2 className="h-3 w-3" />
            </button>
          )}
          {onFullscreen && (
            <button
              onClick={() => onFullscreen(containerRef.current)}
              className="rounded-full bg-black/45 p-1 text-white opacity-0 transition group-hover:opacity-100 hover:bg-rose-500 cursor-pointer"
              title="Fullscreen"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          )}
          <span
            className={`rounded-full p-1 ${
              micOn ? 'bg-emerald-500/80 text-white' : 'bg-rose-600/85 text-white'
            }`}
          >
            {micOn ? <Mic className="h-2.5 w-2.5" /> : <MicOff className="h-2.5 w-2.5" />}
          </span>
        </div>
      </div>
    </div>
  );
}

export function FloatingVideoWindows({ hidden = false }: { hidden?: boolean }) {
  const { user, room } = useAuth();
  const {
    call,
    partner,
    partnerOnline,
    remoteAudioLevel,
    localAudioLevel,
    callMinimized,
    setCallMinimized,
    movieVolume,
    setMovieVolume,
    callVolume,
    setCallVolume,
  } = useRoom();
  const [mixerOpen, setMixerOpen] = useState(false);
  const navigate = useNavigate();

  if (hidden || !room) return null;

  const isActive = call.status !== 'idle';
  const partnerMember = room.members.find((m) => m.id !== user?.id);
  const partnerLabel = partner?.displayName || partnerMember?.displayName || 'Partner';
  const combinedWaveLevel = Math.max(remoteAudioLevel, localAudioLevel);

  const handlePip = async (videoEl: HTMLVideoElement | null) => {
    if (!videoEl || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await videoEl.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP gesture restriction
    }
  };

  const handleFullscreen = async (el: HTMLDivElement | null) => {
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen failure
    }
  };

  const qualityColor: Record<string, string> = {
    excellent: 'text-emerald-600 bg-emerald-50',
    good: 'text-teal-600 bg-teal-50',
    fair: 'text-amber-600 bg-amber-50',
    poor: 'text-rose-600 bg-rose-50',
    offline: 'text-rose-400 bg-rose-50',
  };

  return (
    <motion.div
      drag
      dragMomentum={false}
      dragElastic={0.08}
      className="fixed right-4 bottom-20 z-30 flex flex-col items-end gap-2 sm:bottom-5"
    >
      {!isActive ? (
        <div className="glass-panel flex items-center gap-2.5 rounded-2xl px-3.5 py-2.5 shadow-xl">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-pink-500 text-white">
            <Video className="h-4 w-4" />
          </div>
          <div className="mr-1">
            <p className="text-xs font-semibold text-rose-950">Live Video Call</p>
            <p className="text-[11px] text-rose-600">
              {partnerOnline ? `${partnerLabel} is in room` : 'Waiting for partner'}
            </p>
          </div>
          <button
            onClick={() => void call.startCall({ video: true, audio: true })}
            className="rounded-xl bg-gradient-to-r from-rose-500 to-pink-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:opacity-95 cursor-pointer"
          >
            Join Call
          </button>
        </div>
      ) : callMinimized ? (
        /* Sleek Draggable Floating Mini PiP Call Bubble (audio stays 100% live!) */
        <div className="flex flex-col items-end gap-2">
          {mixerOpen && (
            <div
              data-testid="floating-audio-mixer"
              className="glass-panel w-60 space-y-2.5 rounded-2xl p-3 text-xs shadow-2xl ring-1 ring-rose-200"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-900">
                  <Film className="h-3.5 w-3.5 text-rose-500" /> Movie / Stream
                </span>
                <span className="font-mono text-[10px] text-rose-600">{Math.round(movieVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={movieVolume}
                onChange={(e) => setMovieVolume(Number(e.target.value))}
                className="w-full accent-rose-500"
                aria-label="Floating mixer movie volume"
              />
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-900">
                  <Headphones className="h-3.5 w-3.5 text-emerald-600" /> Partner Voice
                </span>
                <span className="font-mono text-[10px] text-emerald-700">{Math.round(callVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={callVolume}
                onChange={(e) => setCallVolume(Number(e.target.value))}
                className="w-full accent-emerald-500"
                aria-label="Floating mixer partner call volume"
              />
            </div>
          )}

          <div
            data-testid="mini-call-bubble"
            className="glass-panel flex items-center gap-2.5 rounded-full px-3.5 py-2 shadow-2xl ring-1 ring-rose-300/70"
          >
            <div className="flex -space-x-2.5 cursor-grab active:cursor-grabbing">
              <AvatarCircle
                name={partnerLabel}
                avatarUrl={partner?.avatarUrl || partnerMember?.avatarUrl}
                speaking={remoteAudioLevel > 0.12}
                size="h-9 w-9"
              />
              <AvatarCircle
                name={user?.displayName || 'You'}
                avatarUrl={user?.avatarUrl}
                speaking={localAudioLevel > 0.12}
                size="h-9 w-9"
              />
            </div>

            <div className="flex flex-col pr-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-rose-950 max-w-[90px] truncate">
                  {partnerLabel}
                </span>
                <AudioWaveBars level={combinedWaveLevel} />
              </div>
              <span className="text-[10px] font-medium text-emerald-600">
                {call.status === 'connected' ? 'Audio live' : call.status}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setMixerOpen((v) => !v)}
              data-testid="mini-mixer-toggle"
              className={`rounded-full p-2 transition cursor-pointer ${
                mixerOpen ? 'bg-violet-500 text-white' : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
              }`}
              title="Audio Mixer (Movie vs Call)"
              aria-label="Toggle audio mixer"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={call.toggleMic}
              className={`rounded-full p-2 transition cursor-pointer ${
                call.micOn
                  ? 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                  : 'bg-rose-500 text-white'
              }`}
              title={call.micOn ? 'Mute microphone' : 'Unmute microphone'}
              aria-label={call.micOn ? 'Mute call mic' : 'Unmute call mic'}
            >
              {call.micOn ? <Mic className="h-3.5 w-3.5" /> : <MicOff className="h-3.5 w-3.5" />}
            </button>

            <button
              onClick={() => setCallMinimized(false)}
              className="rounded-full bg-white p-2 text-rose-700 shadow-sm hover:bg-rose-50 cursor-pointer"
              title="Expand video call"
              aria-label="Expand video call"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={call.stopCall}
              className="rounded-full bg-rose-600 p-2 text-white hover:bg-rose-700 cursor-pointer"
              title="End call"
              aria-label="End mini call"
            >
              <PhoneOff className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="glass-panel rounded-3xl p-2.5 shadow-2xl">
          <div className="mb-2 flex items-center justify-between px-1.5">
            <div className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  qualityColor[call.stats.quality] || qualityColor.offline
                }`}
              >
                <Wifi className="h-3 w-3" />
                {call.status === 'connected'
                  ? `${call.stats.quality} ${call.stats.rttMs !== null ? `(${call.stats.rttMs}ms)` : ''}`
                  : call.status}
              </span>
              <button
                type="button"
                onClick={() => navigate('/room/call')}
                className="text-[10px] font-semibold text-rose-600 hover:underline cursor-pointer"
              >
                Full Lounge
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMixerOpen((v) => !v)}
                className={`rounded-full p-1 cursor-pointer ${
                  mixerOpen ? 'bg-violet-500 text-white' : 'text-rose-600 hover:bg-rose-100'
                }`}
                title="Movie & Call Audio Mixer"
                aria-label="Toggle call audio mixer"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => setCallMinimized(true)}
                className="rounded-full p-1 text-rose-600 hover:bg-rose-100 cursor-pointer"
                title="Minimize to audio bubble"
                aria-label="Minimize video call"
              >
                <Minimize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {mixerOpen && (
            <div className="mb-2 grid grid-cols-2 gap-2 rounded-2xl bg-white/80 p-2 text-[11px] ring-1 ring-rose-100">
              <label className="flex flex-col gap-1 font-semibold text-rose-900">
                <span>Movie ({Math.round(movieVolume * 100)}%)</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={movieVolume}
                  onChange={(e) => setMovieVolume(Number(e.target.value))}
                  className="accent-rose-500"
                />
              </label>
              <label className="flex flex-col gap-1 font-semibold text-emerald-800">
                <span>Call ({Math.round(callVolume * 100)}%)</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={callVolume}
                  onChange={(e) => setCallVolume(Number(e.target.value))}
                  className="accent-emerald-500"
                />
              </label>
            </div>
          )}

          <div className="flex flex-col gap-2 sm:flex-row">
            <VideoFeed
              stream={call.remoteStream}
              isRemote
              label={partnerLabel}
              cameraOn={partner?.cameraOn ?? Boolean(call.remoteStream)}
              micOn={partner?.micOn ?? Boolean(call.remoteStream)}
              avatarUrl={partner?.avatarUrl || partnerMember?.avatarUrl}
              onTogglePip={handlePip}
              onFullscreen={handleFullscreen}
            />
            <VideoFeed
              stream={call.localStream}
              mirror
              label={`${user?.displayName || 'You'} (You)`}
              cameraOn={call.cameraOn}
              micOn={call.micOn}
              avatarUrl={user?.avatarUrl}
              onFullscreen={handleFullscreen}
            />
          </div>

          {call.error && (
            <p className="mt-1.5 max-w-xs rounded-xl bg-rose-50 px-2.5 py-1 text-[11px] text-rose-700">
              {call.error}
            </p>
          )}

          <div className="mt-2 flex items-center justify-center gap-2">
            <button
              onClick={call.toggleMic}
              className={`rounded-full p-2 transition cursor-pointer ${
                call.micOn
                  ? 'bg-white text-rose-800 shadow-sm hover:bg-rose-50'
                  : 'bg-rose-500 text-white'
              }`}
              title={call.micOn ? 'Mute microphone' : 'Unmute microphone'}
            >
              {call.micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            </button>

            <button
              onClick={call.toggleCamera}
              className={`rounded-full p-2 transition cursor-pointer ${
                call.cameraOn
                  ? 'bg-white text-rose-800 shadow-sm hover:bg-rose-50'
                  : 'bg-rose-500 text-white'
              }`}
              title={call.cameraOn ? 'Turn camera off' : 'Turn camera on'}
            >
              {call.cameraOn ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}
            </button>

            {call.cameras.length > 1 && (
              <button
                onClick={() => void call.switchCamera()}
                className="rounded-full bg-white p-2 text-rose-800 shadow-sm hover:bg-rose-50 cursor-pointer"
                title="Switch camera"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            )}

            <button
              onClick={call.stopCall}
              className="rounded-full bg-rose-600 p-2 text-white shadow-sm hover:bg-rose-700 cursor-pointer"
              title="Leave video call"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
}
