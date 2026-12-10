import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Camera,
  CameraOff,
  Eye,
  EyeOff,
  Mic,
  MicOff,
  User,
  Users,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { withAuthUrl } from '../../lib/api';

function CircleVideo({
  stream,
  cameraOn,
  label,
  avatarUrl,
  speaking,
  mirror,
  sizeClass,
  testId,
}: {
  stream: MediaStream | null;
  cameraOn: boolean;
  label: string;
  avatarUrl?: string | null;
  speaking: boolean;
  mirror?: boolean;
  sizeClass: string;
  testId?: string;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    if (stream) {
      void el.play().catch(() => {});
    }
  }, [stream]);

  return (
    <div
      data-testid={testId}
      className={`relative ${sizeClass} shrink-0 overflow-hidden rounded-full border-2 bg-gradient-to-br from-rose-950 via-purple-950 to-rose-900 shadow-2xl transition ${
        speaking
          ? 'border-emerald-400 ring-2 ring-emerald-400/70'
          : 'border-white/85 ring-1 ring-black/30'
      }`}
    >
      {/* Muted here so RoomProvider's persistent <audio> handles call sound seamlessly */}
      <video
        ref={ref}
        autoPlay
        playsInline
        muted
        className={`h-full w-full object-cover transition-opacity duration-200 ${
          mirror ? '-scale-x-100' : ''
        } ${stream && cameraOn ? 'opacity-100' : 'opacity-0'}`}
      />
      {(!stream || !cameraOn) && (
        <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-rose-500/80 to-violet-600/80 text-white font-bold">
          {avatarUrl ? (
            <img src={withAuthUrl(avatarUrl)} alt={label} className="h-full w-full object-cover" />
          ) : (
            <span className="text-sm">{label.slice(0, 1).toUpperCase()}</span>
          )}
        </div>
      )}
    </div>
  );
}

export function FullscreenPartnerCircles({
  containerRef,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { user, room } = useAuth();
  const { call, partner, remoteAudioLevel, localAudioLevel } = useRoom();

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSelf, setShowSelf] = useState(true);
  const [compactSize, setCompactSize] = useState<'sm' | 'md'>('sm');
  const [hiddenCircles, setHiddenCircles] = useState(false);
  const [dismissedIdlePrompt, setDismissedIdlePrompt] = useState(false);

  useEffect(() => {
    const syncFullscreenState = () => {
      const fsEl =
        document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element | null }).webkitFullscreenElement ||
        null;
      const active = Boolean(fsEl && containerRef.current && (fsEl === containerRef.current || containerRef.current.contains(fsEl)));
      setIsFullscreen(active);
      if (!active) {
        setDismissedIdlePrompt(false);
        setHiddenCircles(false);
      }
    };

    syncFullscreenState();
    document.addEventListener('fullscreenchange', syncFullscreenState);
    document.addEventListener('webkitfullscreenchange', syncFullscreenState);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreenState);
      document.removeEventListener('webkitfullscreenchange', syncFullscreenState);
    };
  }, [containerRef]);

  if (!isFullscreen || !room) return null;

  const isCallActive = call.status !== 'idle';
  const partnerMember = room.members.find((m) => m.id !== user?.id);
  const partnerName = partner?.displayName || partnerMember?.displayName || 'Partner';
  const partnerAvatar = partner?.avatarUrl || partnerMember?.avatarUrl;

  if (!isCallActive && dismissedIdlePrompt) {
    return null;
  }

  return (
    <div
      data-testid="fullscreen-partner-overlay"
      className="pointer-events-none absolute inset-0 z-50 overflow-hidden"
    >
      <motion.div
        drag
        dragConstraints={containerRef}
        dragMomentum={false}
        dragElastic={0.05}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        className="pointer-events-auto absolute top-4 right-4 flex flex-col items-end gap-1.5 select-none"
      >
        {!isCallActive ? (
          <div className="flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1.5 text-[11px] font-semibold text-white/90 shadow-lg ring-1 ring-white/20 backdrop-blur-md opacity-75 transition hover:opacity-100">
            <button
              type="button"
              onClick={() => void call.startCall({ video: true, audio: true })}
              data-testid="fullscreen-join-call-circle"
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-rose-500 to-pink-500 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
            >
              <Video className="h-3 w-3" />
              Video Circle
            </button>
            <button
              type="button"
              onClick={() => setDismissedIdlePrompt(true)}
              className="rounded-full p-1 text-white/70 hover:bg-white/15 hover:text-white cursor-pointer"
              title="Hide button"
              aria-label="Hide fullscreen video circle button"
            >
              <X className="h-3 w-3" />
            </button>
          </div>
        ) : hiddenCircles ? (
          <button
            type="button"
            onClick={() => setHiddenCircles(false)}
            className="inline-flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[11px] font-semibold text-white shadow-lg ring-1 ring-white/25 backdrop-blur-md opacity-75 hover:opacity-100 cursor-pointer"
          >
            <Eye className="h-3.5 w-3.5 text-rose-400" />
            Show Partner Circle
          </button>
        ) : (
          <div
            data-testid="fullscreen-circle-group"
            className="group flex flex-col items-end gap-1.5 opacity-85 transition-opacity hover:opacity-100"
          >
            {/* Compact Draggable Circular Partner & Self Video Bubbles */}
            <div className="flex items-end cursor-grab active:cursor-grabbing">
              <CircleVideo
                stream={call.remoteStream}
                cameraOn={partner?.cameraOn ?? Boolean(call.remoteStream)}
                label={partnerName}
                avatarUrl={partnerAvatar}
                speaking={remoteAudioLevel > 0.12}
                sizeClass={compactSize === 'sm' ? 'h-20 w-20 sm:h-22 sm:w-22' : 'h-28 w-28 sm:h-32 sm:w-32'}
                testId="fullscreen-partner-circle"
              />
              {showSelf && (
                <div className="-ml-4">
                  <CircleVideo
                    stream={call.localStream}
                    cameraOn={call.cameraOn}
                    label={user?.displayName || 'You'}
                    avatarUrl={user?.avatarUrl}
                    speaking={localAudioLevel > 0.12}
                    mirror
                    sizeClass={compactSize === 'sm' ? 'h-11 w-11 sm:h-12 sm:w-12' : 'h-14 w-14 sm:h-16 sm:w-16'}
                    testId="fullscreen-self-circle"
                  />
                </div>
              )}
            </div>

            {/* Minimal hover/tap control bar */}
            <div className="flex items-center gap-1 rounded-full bg-black/65 px-2 py-1 text-white shadow-lg ring-1 ring-white/20 backdrop-blur-md transition sm:opacity-70 sm:group-hover:opacity-100">
              <button
                type="button"
                onClick={call.toggleMic}
                className={`rounded-full p-1.5 transition cursor-pointer ${
                  call.micOn ? 'hover:bg-white/15' : 'bg-rose-500 text-white'
                }`}
                title={call.micOn ? 'Mute mic' : 'Unmute mic'}
                aria-label="Toggle fullscreen mic"
              >
                {call.micOn ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={call.toggleCamera}
                className={`rounded-full p-1.5 transition cursor-pointer ${
                  call.cameraOn ? 'hover:bg-white/15' : 'bg-rose-500 text-white'
                }`}
                title={call.cameraOn ? 'Turn camera off' : 'Turn camera on'}
                aria-label="Toggle fullscreen camera"
              >
                {call.cameraOn ? <Camera className="h-3 w-3" /> : <CameraOff className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => setShowSelf((s) => !s)}
                className="rounded-full p-1.5 hover:bg-white/15 cursor-pointer"
                title={showSelf ? 'Partner circle only' : 'Show both circles'}
                aria-label="Toggle self circle"
              >
                {showSelf ? <Users className="h-3 w-3" /> : <User className="h-3 w-3" />}
              </button>
              <button
                type="button"
                onClick={() => setCompactSize((sz) => (sz === 'sm' ? 'md' : 'sm'))}
                className="rounded-full px-1.5 py-0.5 text-[10px] font-bold hover:bg-white/15 cursor-pointer"
                title="Resize circle"
              >
                {compactSize === 'sm' ? 'S' : 'M'}
              </button>
              <button
                type="button"
                onClick={() => setHiddenCircles(true)}
                className="rounded-full p-1.5 hover:bg-white/15 cursor-pointer"
                title="Hide circles"
                aria-label="Hide partner circles"
              >
                <EyeOff className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
