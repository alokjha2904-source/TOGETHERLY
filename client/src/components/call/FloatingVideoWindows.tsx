import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Camera,
  CameraOff,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  PhoneOff,
  PictureInPicture2,
  RefreshCw,
  Video,
  Wifi,
} from 'lucide-react';
import { useRoom } from '../../context/RoomContext';
import { useAuth } from '../../context/AuthContext';
import { withAuthUrl } from '../../lib/api';

function VideoFeed({
  stream,
  muted,
  mirror,
  label,
  cameraOn,
  micOn,
  avatarUrl,
  onTogglePip,
  onFullscreen,
}: {
  stream: MediaStream | null;
  muted?: boolean;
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
    }
  }, [stream]);

  return (
    <div
      ref={containerRef}
      className="group relative aspect-video w-44 overflow-hidden rounded-2xl border border-white/75 bg-gradient-to-br from-rose-950/90 via-purple-950/85 to-rose-900/90 shadow-xl sm:w-52"
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted}
        className={`h-full w-full object-cover transition-opacity duration-300 ${
          mirror ? '-scale-x-100' : ''
        } ${stream && cameraOn ? 'opacity-100' : 'opacity-0'}`}
      />

      {(!stream || !cameraOn) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-rose-100/20 to-violet-200/20 text-white">
          {avatarUrl ? (
            <img
              src={withAuthUrl(avatarUrl)}
              alt={label}
              className="h-12 w-12 rounded-full border-2 border-white/70 object-cover"
            />
          ) : (
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-400/40 text-lg font-semibold text-white ring-2 ring-white/40">
              {label.slice(0, 1).toUpperCase()}
            </div>
          )}
          <span className="text-[11px] font-medium text-rose-100/90">
            {stream ? 'Camera paused' : 'Camera off'}
          </span>
        </div>
      )}

      {/* Overlay name & mic badge */}
      <div className="absolute inset-x-2 bottom-2 flex items-center justify-between">
        <span className="rounded-full bg-black/45 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-md">
          {label}
        </span>
        <div className="flex items-center gap-1">
          {onTogglePip && stream && (
            <button
              onClick={() => onTogglePip(videoRef.current)}
              className="rounded-full bg-black/45 p-1 text-white opacity-0 transition group-hover:opacity-100 hover:bg-rose-500 cursor-pointer"
              title="Picture-in-Picture"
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
  const { call, partner, partnerOnline } = useRoom();
  const [minimized, setMinimized] = useState(false);

  if (hidden || !room) return null;

  const isActive = call.status !== 'idle';
  const partnerMember = room.members.find((m) => m.id !== user?.id);
  const partnerLabel = partner?.displayName || partnerMember?.displayName || 'Partner';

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
              <span className="cursor-grab text-[10px] text-rose-400 active:cursor-grabbing">
                Drag
              </span>
            </div>
            <button
              onClick={() => setMinimized((m) => !m)}
              className="rounded-full p-1 text-rose-600 hover:bg-rose-100 cursor-pointer"
              title={minimized ? 'Expand videos' : 'Minimize videos'}
            >
              {minimized ? <Maximize2 className="h-3.5 w-3.5" /> : <Minimize2 className="h-3.5 w-3.5" />}
            </button>
          </div>

          {!minimized && (
            <div className="flex flex-col gap-2 sm:flex-row">
              <VideoFeed
                stream={call.remoteStream}
                label={partnerLabel}
                cameraOn={partner?.cameraOn ?? Boolean(call.remoteStream)}
                micOn={partner?.micOn ?? Boolean(call.remoteStream)}
                avatarUrl={partner?.avatarUrl || partnerMember?.avatarUrl}
                onTogglePip={handlePip}
                onFullscreen={handleFullscreen}
              />
              <VideoFeed
                stream={call.localStream}
                muted
                mirror
                label={`${user?.displayName || 'You'} (You)`}
                cameraOn={call.cameraOn}
                micOn={call.micOn}
                avatarUrl={user?.avatarUrl}
                onFullscreen={handleFullscreen}
              />
            </div>
          )}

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
