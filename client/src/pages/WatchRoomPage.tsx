import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Camera,
  CameraOff,
  Clock,
  Film,
  Gamepad2,
  Globe,
  Heart,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Music2,
  Pause,
  PictureInPicture2,
  Play,
  PhoneOff,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Video,
  Wifi,
  Youtube,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRoom } from '../context/RoomContext';
import { withAuthUrl } from '../lib/api';
import { LocalMoviePlayer } from '../components/watch/LocalMoviePlayer';
import { YouTubePlayer } from '../components/watch/YouTubePlayer';
import { UniversalOnlinePlayer } from '../components/watch/UniversalOnlinePlayer';
import { ChatPanel } from '../components/chat/ChatPanel';
import { InteractionDock } from '../components/romantic/InteractionDock';
import { BollywoodMusicLounge } from '../components/music/BollywoodMusicLounge';
import { GamesHub } from '../components/games/GamesHub';

function formatTimer(seconds: number): string {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  return `${hrs > 0 ? `${hrs}:` : ''}${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function VideoCallStage() {
  const { user, room } = useAuth();
  const { call, partner, partnerOnline, setCallMinimized } = useRoom();
  const navigate = useNavigate();
  const localRef = useRef<HTMLVideoElement | null>(null);
  const remoteRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (localRef.current) {
      localRef.current.srcObject = call.localStream;
      if (call.localStream) void localRef.current.play().catch(() => {});
    }
  }, [call.localStream]);

  useEffect(() => {
    if (remoteRef.current) {
      remoteRef.current.srcObject = call.remoteStream;
      if (call.remoteStream) void remoteRef.current.play().catch(() => {});
    }
  }, [call.remoteStream]);

  const partnerMember = room?.members.find((m) => m.id !== user?.id);
  const partnerName = partner?.displayName || partnerMember?.displayName || 'Partner';

  const handlePip = async () => {
    if (!remoteRef.current || !document.pictureInPictureEnabled) return;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else await remoteRef.current.requestPictureInPicture();
    } catch {
      // Ignore
    }
  };

  const handleFullscreen = async () => {
    if (!stageRef.current) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stageRef.current.requestFullscreen();
    } catch {
      // Ignore
    }
  };

  return (
    <div ref={stageRef} className="glass-dark overflow-hidden rounded-3xl p-5 text-white shadow-2xl">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-romantic text-3xl font-semibold text-rose-50">
            Live Video Lounge
          </h2>
          <p className="text-xs text-rose-200/80">
            {call.status === 'idle'
              ? 'Camera and microphone remain off until you grant explicit permission.'
              : `Call Status: ${call.status}${call.stats.rttMs !== null ? ` • ${call.stats.rttMs} ms` : ''}`}
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-rose-100">
            <Wifi className="h-3.5 w-3.5 text-emerald-400" />
            {call.stats.hasTurn ? 'STUN + TURN Ready' : 'STUN P2P'}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-rose-100">
            <ShieldCheck className="h-3.5 w-3.5 text-pink-300" />
            Private P2P
          </span>
        </div>
      </div>

      {call.error && (
        <div className="mb-4 rounded-2xl border border-rose-400/40 bg-rose-500/20 px-4 py-2.5 text-xs text-rose-100">
          {call.error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {/* Partner Feed */}
        <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/15 bg-black/50">
          <video
            ref={remoteRef}
            autoPlay
            playsInline
            muted
            data-remote-call-video="true"
            className={`h-full w-full object-cover ${call.remoteStream ? 'opacity-100' : 'opacity-0'}`}
          />
          {!call.remoteStream && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
              {partnerMember?.avatarUrl ? (
                <img
                  src={withAuthUrl(partnerMember.avatarUrl)}
                  alt={partnerName}
                  className="h-20 w-20 rounded-full border-2 border-rose-300/60 object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-rose-500/30 text-2xl font-bold text-rose-100">
                  {partnerName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <p className="text-sm font-medium text-rose-100">{partnerName}</p>
              <p className="text-xs text-rose-200/70">
                {partnerOnline ? 'Waiting for partner to start camera...' : 'Partner is currently away'}
              </p>
            </div>
          )}
          <div className="absolute bottom-3 left-3 rounded-full bg-black/50 px-3 py-1 text-xs backdrop-blur-md">
            {partnerName}
          </div>
        </div>

        {/* Local Feed */}
        <div className="relative aspect-video overflow-hidden rounded-2xl border border-white/15 bg-black/50">
          <video
            ref={localRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full -scale-x-100 object-cover ${
              call.localStream && call.cameraOn ? 'opacity-100' : 'opacity-0'
            }`}
          />
          {(!call.localStream || !call.cameraOn) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-violet-500/30 text-2xl font-bold text-rose-100">
                {user?.displayName.slice(0, 1).toUpperCase()}
              </div>
              <p className="text-sm font-medium text-rose-100">{user?.displayName} (You)</p>
              <p className="text-xs text-rose-200/70">
                {call.localStream ? 'Camera paused' : 'Click Enable Camera & Mic below'}
              </p>
            </div>
          )}
          <div className="absolute bottom-3 left-3 rounded-full bg-black/50 px-3 py-1 text-xs backdrop-blur-md">
            You
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        {call.status === 'idle' || call.status === 'error' ? (
          <>
            <button
              type="button"
              onClick={() => void call.startCall({ video: true, audio: true })}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-pink-500 to-violet-500 px-6 py-3 text-sm font-semibold text-white shadow-lg cursor-pointer"
            >
              <Video className="h-4 w-4" />
              Enable Camera & Mic
            </button>
            <button
              type="button"
              onClick={() => void call.startCall({ video: false, audio: true })}
              className="inline-flex items-center gap-2 rounded-2xl bg-white/15 px-5 py-3 text-sm font-semibold text-rose-100 hover:bg-white/25 cursor-pointer"
            >
              <Mic className="h-4 w-4" />
              Audio Only
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={call.toggleMic}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold cursor-pointer ${
                call.micOn ? 'bg-white/15 text-white' : 'bg-rose-500 text-white'
              }`}
            >
              {call.micOn ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
              {call.micOn ? 'Mute' : 'Unmute'}
            </button>

            <button
              type="button"
              onClick={call.toggleCamera}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-semibold cursor-pointer ${
                call.cameraOn ? 'bg-white/15 text-white' : 'bg-rose-500 text-white'
              }`}
            >
              {call.cameraOn ? <Camera className="h-4 w-4" /> : <CameraOff className="h-4 w-4" />}
              {call.cameraOn ? 'Camera Off' : 'Camera On'}
            </button>

            {call.cameras.length > 1 && (
              <button
                type="button"
                onClick={() => void call.switchCamera()}
                className="inline-flex items-center gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
                Switch Camera
              </button>
            )}

            <button
              type="button"
              onClick={() => void handlePip()}
              disabled={!call.remoteStream}
              className="inline-flex items-center gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/25 disabled:opacity-40 cursor-pointer"
            >
              <PictureInPicture2 className="h-4 w-4" />
              PiP
            </button>

            <button
              type="button"
              onClick={() => {
                setCallMinimized(true);
                navigate('/room');
              }}
              data-testid="minimize-call-to-bubble"
              className="inline-flex items-center gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
            >
              <Minimize2 className="h-4 w-4" />
              Mini Bubble
            </button>

            <button
              type="button"
              onClick={() => void handleFullscreen()}
              className="inline-flex items-center gap-2 rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/25 cursor-pointer"
            >
              <Maximize2 className="h-4 w-4" />
              Fullscreen
            </button>

            <button
              type="button"
              onClick={call.stopCall}
              className="inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
            >
              <PhoneOff className="h-4 w-4" />
              End Call
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function WatchRoomPage({
  initialView = 'auto',
}: {
  initialView?: 'auto' | 'movie' | 'youtube' | 'online' | 'call' | 'music' | 'games';
}) {
  const { room } = useAuth();
  const {
    socket,
    watchMode,
    setWatchMode,
    partner,
    partnerOnline,
    call,
    dateTimer,
    socketConnected,
  } = useRoom();
  const navigate = useNavigate();

  const [displaySeconds, setDisplaySeconds] = useState(0);

  useEffect(() => {
    if (initialView === 'movie' && watchMode !== 'local') {
      setWatchMode('local');
    } else if (initialView === 'youtube' && watchMode !== 'youtube') {
      setWatchMode('youtube');
    } else if (initialView === 'online' && watchMode !== 'online') {
      setWatchMode('online');
    }
  }, [initialView, setWatchMode, watchMode]);

  useEffect(() => {
    const calc = () => {
      const extra =
        dateTimer.timerRunning && dateTimer.timerStartedAt
          ? Math.floor((Date.now() - dateTimer.timerStartedAt) / 1000)
          : 0;
      setDisplaySeconds(dateTimer.timerAccumulatedSeconds + extra);
    };
    calc();
    const id = window.setInterval(calc, 1000);
    return () => clearInterval(id);
  }, [dateTimer]);

  if (!room) {
    return (
      <div className="glass-panel mx-auto max-w-xl rounded-3xl p-8 text-center">
        <Heart className="mx-auto mb-3 h-10 w-10 text-rose-500" />
        <h2 className="font-romantic text-3xl font-semibold text-rose-950">
          Create or Join Your Room First
        </h2>
        <p className="mt-2 text-sm text-rose-700">
          Head to your Couple Dashboard to generate an invite code or join your partner&apos;s room.
        </p>
        <Link
          to="/dashboard"
          className="mt-5 inline-flex rounded-2xl bg-gradient-to-r from-rose-500 to-pink-500 px-6 py-3 text-sm font-semibold text-white shadow-md"
        >
          Go to Dashboard
        </Link>
      </div>
    );
  }

  const activeStage =
    initialView === 'call'
      ? 'call'
      : initialView === 'music'
        ? 'music'
        : initialView === 'games'
          ? 'games'
          : initialView === 'online'
            ? 'online'
            : watchMode === 'local'
              ? 'movie'
              : watchMode === 'online'
                ? 'online'
                : 'youtube';

  return (
    <div className="space-y-4">
      {/* TOP BAR: Partner Status, Connection Quality, Room Code, Date-Night Timer */}
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-3xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 text-xs font-semibold text-rose-900 ring-1 ring-rose-100">
            <span
              className={`h-2 w-2 rounded-full ${
                partnerOnline ? 'bg-emerald-500 animate-pulse' : 'bg-rose-300'
              }`}
            />
            <span>
              {partnerOnline ? `${partner?.displayName} in room` : 'Waiting for partner'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1.5 text-xs font-medium text-rose-700 ring-1 ring-rose-100">
            <Wifi className={`h-3.5 w-3.5 ${socketConnected ? 'text-emerald-500' : 'text-amber-500'}`} />
            <span>
              {call.status === 'connected' && call.stats.rttMs !== null
                ? `${call.stats.quality} (${call.stats.rttMs}ms)`
                : socketConnected
                  ? 'Live Sync Ready'
                  : 'Reconnecting...'}
            </span>
          </div>

          <span className="rounded-full bg-rose-100/80 px-3 py-1.5 font-mono text-xs font-bold text-rose-800">
            {room.inviteCode}
          </span>
        </div>

        {/* Mode Switcher */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-2xl bg-rose-100/70 p-1 text-xs">
            <button
              type="button"
              onClick={() => {
                setWatchMode('local');
                if (initialView !== 'auto') {
                  navigate('/room/movie');
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-semibold transition cursor-pointer ${
                activeStage === 'movie'
                  ? 'bg-white text-rose-950 shadow-sm'
                  : 'text-rose-700'
              }`}
            >
              <Film className="h-3.5 w-3.5" /> Local Movie
            </button>
            <button
              type="button"
              onClick={() => {
                setWatchMode('online');
                if (initialView !== 'auto') {
                  navigate('/room/online');
                }
              }}
              data-testid="tab-online-url"
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-semibold transition cursor-pointer ${
                activeStage === 'online'
                  ? 'bg-white text-rose-950 shadow-sm'
                  : 'text-rose-700'
              }`}
            >
              <Globe className="h-3.5 w-3.5" /> Online URL
            </button>
            <button
              type="button"
              onClick={() => {
                setWatchMode('youtube');
                if (initialView !== 'auto') {
                  navigate('/room/youtube');
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-semibold transition cursor-pointer ${
                activeStage === 'youtube'
                  ? 'bg-white text-rose-950 shadow-sm'
                  : 'text-rose-700'
              }`}
            >
              <Youtube className="h-3.5 w-3.5" /> YouTube
            </button>
            <button
              type="button"
              onClick={() => navigate('/room/call')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-semibold transition cursor-pointer ${
                activeStage === 'call'
                  ? 'bg-white text-rose-950 shadow-sm'
                  : 'text-rose-700'
              }`}
            >
              <Video className="h-3.5 w-3.5" /> Video Call
            </button>
            <button
              type="button"
              onClick={() => navigate('/room/music')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-semibold transition cursor-pointer ${
                activeStage === 'music'
                  ? 'bg-white text-rose-950 shadow-sm'
                  : 'text-rose-700'
              }`}
            >
              <Music2 className="h-3.5 w-3.5" /> Music Lounge
            </button>
            <button
              type="button"
              onClick={() => navigate('/room/games')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-semibold transition cursor-pointer ${
                activeStage === 'games'
                  ? 'bg-white text-rose-950 shadow-sm'
                  : 'text-rose-700'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" /> Games
            </button>
          </div>

          {/* Synchronized Date-Night Timer */}
          <div className="flex items-center gap-1.5 rounded-2xl bg-white/85 px-3 py-1.5 text-xs font-semibold text-rose-900 ring-1 ring-rose-200/70">
            <Clock className="h-3.5 w-3.5 text-rose-500" />
            <span className="font-mono">{formatTimer(displaySeconds)}</span>
            <button
              type="button"
              onClick={() =>
                socket?.emit('datenight:timer', {
                  action: dateTimer.timerRunning ? 'pause' : 'start',
                })
              }
              className="rounded-lg p-1 text-rose-600 hover:bg-rose-100 cursor-pointer"
              title={dateTimer.timerRunning ? 'Pause date timer' : 'Start date timer'}
            >
              {dateTimer.timerRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
            </button>
            <button
              type="button"
              onClick={() => socket?.emit('datenight:timer', { action: 'reset' })}
              className="rounded-lg p-1 text-rose-400 hover:bg-rose-100 hover:text-rose-700 cursor-pointer"
              title="Reset date timer"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* CENTER + RIGHT SIDE */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-8">
          {activeStage === 'call' ? (
            <VideoCallStage />
          ) : activeStage === 'movie' ? (
            <LocalMoviePlayer />
          ) : activeStage === 'online' ? (
            <UniversalOnlinePlayer />
          ) : activeStage === 'music' ? (
            <BollywoodMusicLounge />
          ) : activeStage === 'games' ? (
            <GamesHub />
          ) : (
            <YouTubePlayer />
          )}

          {/* BOTTOM ROMANTIC INTERACTION BAR */}
          <div className="flex justify-center">
            <InteractionDock />
          </div>
        </div>

        <div className="h-[600px] lg:col-span-4 lg:h-[680px]">
          <ChatPanel />
        </div>
      </div>
    </div>
  );
}
