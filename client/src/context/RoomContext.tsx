import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { apiRequest, getStoredToken } from '../lib/api';
import { connectSocket } from '../lib/socket';
import { romanticAudio } from '../lib/sound';
import { useLiveCall } from '../lib/webrtc/useLiveCall';
import { useAuth } from './AuthContext';
import { useThemeAmbience } from './ThemeAmbienceContext';
import type {
  AmbiencePreset,
  ChatMessage,
  DateNightGameState,
  GamesSnapshot,
  LocalMovieWatchState,
  MusicLoungeState,
  OnlineWatchState,
  PresenceMember,
  RomanticBurstEvent,
  RomanticKind,
  StreakData,
  YoutubeQueueItem,
  YoutubeWatchState,
} from '../types';

interface HandHoldState {
  holders: string[];
  connectedSince: number | null;
}

interface DateTimerState {
  timerRunning: boolean;
  timerStartedAt: number | null;
  timerAccumulatedSeconds: number;
  activeSessionId: string | null;
}

export interface LoungeVibeEvent {
  id: string;
  emoji: string;
  label?: string;
  fromName: string;
}

interface RoomContextValue {
  socket: Socket | null;
  socketConnected: boolean;
  serverClockOffsetMs: number;
  presence: PresenceMember[];
  partner: PresenceMember | null;
  partnerOnline: boolean;
  watchMode: 'local' | 'youtube' | 'online';
  setWatchMode: (mode: 'local' | 'youtube' | 'online') => void;
  youtubeState: YoutubeWatchState;
  localMovieState: LocalMovieWatchState;
  onlineState: OnlineWatchState;
  movieVolume: number;
  setMovieVolume: (vol: number) => void;
  callVolume: number;
  setCallVolume: (vol: number) => void;
  musicLounge: MusicLoungeState;
  loungeVibes: LoungeVibeEvent[];
  games: GamesSnapshot | null;
  streakData: StreakData | null;
  refreshStreak: () => Promise<void>;
  streakNudge: { message: string; sentAt: number } | null;
  messages: ChatMessage[];
  partnerTyping: boolean;
  unreadCount: number;
  markChatRead: () => void;
  sendChatMessage: (payload: {
    type: 'text' | 'gif' | 'image' | 'voice' | 'romantic';
    content: string;
    mediaUrl?: string;
    mediaDuration?: number;
  }) => Promise<void>;
  emitTyping: (isTyping: boolean) => void;
  bursts: RomanticBurstEvent[];
  sendRomantic: (kind: RomanticKind) => void;
  handHold: HandHoldState;
  toggleHoldHands: (holding: boolean) => void;
  handHoldModalOpen: boolean;
  setHandHoldModalOpen: (open: boolean) => void;
  dateTimer: DateTimerState;
  dateGame: DateNightGameState;
  call: ReturnType<typeof useLiveCall>;
  remoteAudioLevel: number;
  localAudioLevel: number;
  callMinimized: boolean;
  setCallMinimized: React.Dispatch<React.SetStateAction<boolean>>;
  updateRoomAmbience: (preset: AmbiencePreset) => void;
  emitMusicSync: (override?: Partial<{ sharedMode: boolean; trackId: string; isPlaying: boolean; ambienceId: string | null }>) => void;
}

const DEFAULT_YOUTUBE_STATE: YoutubeWatchState = {
  videoId: null,
  title: null,
  queue: [],
  isPlaying: false,
  currentTime: 0,
  playbackRate: 1,
  serverTimestamp: Date.now(),
  updatedBy: null,
};

const DEFAULT_LOCAL_STATE: LocalMovieWatchState = {
  fileId: null,
  fileName: null,
  fileSize: 0,
  mimeType: null,
  duration: 0,
  hostUserId: null,
  streamMode: 'datachannel',
  subtitleName: null,
  subtitleVtt: null,
  isPlaying: false,
  currentTime: 0,
  playbackRate: 1,
  serverTimestamp: Date.now(),
  updatedBy: null,
};

const DEFAULT_ONLINE_STATE: OnlineWatchState = {
  sourceUrl: null,
  resolvedUrl: null,
  provider: 'webpage',
  streamType: 'webpage',
  videoId: null,
  channelName: null,
  title: null,
  posterUrl: null,
  iframeLikelyBlocked: false,
  note: null,
  isPlaying: false,
  currentTime: 0,
  playbackRate: 1,
  countdownTargetAt: null,
  serverTimestamp: Date.now(),
  updatedBy: null,
};

const DEFAULT_MUSIC_LOUNGE: MusicLoungeState = {
  stationId: 'arijit-lofi',
  currentTrack: null,
  queue: [],
  isPlaying: false,
  currentTime: 0,
  serverTimestamp: Date.now(),
  updatedBy: null,
};

const DEFAULT_GAME_STATE: DateNightGameState = {
  category: 'questions',
  promptId: null,
  promptText: null,
  answers: {},
  revealed: false,
};

const RoomContext = createContext<RoomContextValue | null>(null);

function useStreamAudioLevel(stream: MediaStream | null, enabled: boolean): number {
  const [level, setLevel] = useState(0);

  useEffect(() => {
    if (!stream || !enabled || stream.getAudioTracks().length === 0) {
      setLevel(0);
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let ctx: AudioContext | null = null;
    let timer = 0;
    try {
      ctx = new AudioCtx();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);

      timer = window.setInterval(() => {
        analyser.getByteFrequencyData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i];
        const avg = sum / buf.length / 255;
        setLevel(Math.min(1, avg * 2.6));
      }, 130);
    } catch {
      // Audio analyser unsupported
    }

    return () => {
      if (timer) clearInterval(timer);
      if (ctx) void ctx.close().catch(() => {});
      setLevel(0);
    };
  }, [enabled, stream]);

  return level;
}

export function RoomProvider({ children }: { children: React.ReactNode }) {
  const { user, room, refreshMe } = useAuth();
  const {
    setAmbiencePreset,
    soundEffectsEnabled,
    musicTrackId,
    musicPlaying,
    sharedMusicMode,
    ambienceSound,
    applyRemoteMusicSync,
  } = useThemeAmbience();

  const [socket, setSocket] = useState<Socket | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState(0);
  const [presence, setPresence] = useState<PresenceMember[]>([]);
  const [watchMode, setWatchModeState] = useState<'local' | 'youtube' | 'online'>('youtube');
  const [youtubeState, setYoutubeState] = useState<YoutubeWatchState>(DEFAULT_YOUTUBE_STATE);
  const [localMovieState, setLocalMovieState] = useState<LocalMovieWatchState>(DEFAULT_LOCAL_STATE);
  const [onlineState, setOnlineState] = useState<OnlineWatchState>(DEFAULT_ONLINE_STATE);
  const [movieVolume, setMovieVolumeState] = useState(0.85);
  const [callVolume, setCallVolumeState] = useState(1);
  const [musicLounge, setMusicLounge] = useState<MusicLoungeState>(DEFAULT_MUSIC_LOUNGE);
  const [loungeVibes, setLoungeVibes] = useState<LoungeVibeEvent[]>([]);
  const [games, setGames] = useState<GamesSnapshot | null>(null);
  const [streakData, setStreakData] = useState<StreakData | null>(null);
  const [streakNudge, setStreakNudge] = useState<{ message: string; sentAt: number } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [bursts, setBursts] = useState<RomanticBurstEvent[]>([]);
  const [handHold, setHandHold] = useState<HandHoldState>({ holders: [], connectedSince: null });
  const [handHoldModalOpen, setHandHoldModalOpen] = useState(false);
  const [callMinimized, setCallMinimized] = useState(false);
  const [dateTimer, setDateTimer] = useState<DateTimerState>({
    timerRunning: false,
    timerStartedAt: null,
    timerAccumulatedSeconds: 0,
    activeSessionId: null,
  });
  const [dateGame, setDateGame] = useState<DateNightGameState>(DEFAULT_GAME_STATE);

  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const typingTimeoutRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(soundEffectsEnabled);
  soundEnabledRef.current = soundEffectsEnabled;

  const partner = presence.find((p) => p.userId !== user?.id) || null;
  const partnerOnline = Boolean(partner?.online);

  const call = useLiveCall({
    socket,
    userId: user?.id,
    partnerOnline,
    roomId: room?.id,
  });

  // Immortal top-level <audio> element so call audio NEVER stops when minimized or navigating tabs!
  useEffect(() => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl) return;

    const stream = call.remoteStream;
    if (!stream) {
      audioEl.srcObject = null;
      return;
    }

    audioEl.srcObject = stream;
    audioEl.volume = Math.max(0, Math.min(1, callVolume));
    audioEl.muted = callVolume <= 0.005;
    void audioEl.play().catch(() => {});

    const handleAddTrack = () => {
      audioEl.srcObject = stream;
      audioEl.volume = Math.max(0, Math.min(1, callVolume));
      audioEl.muted = callVolume <= 0.005;
      void audioEl.play().catch(() => {});
    };
    stream.addEventListener('addtrack', handleAddTrack);
    return () => {
      stream.removeEventListener('addtrack', handleAddTrack);
    };
  }, [call.remoteStream, callVolume]);

  useEffect(() => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl) return;
    audioEl.volume = Math.max(0, Math.min(1, callVolume));
    audioEl.muted = callVolume <= 0.005;
  }, [callVolume]);

  const setMovieVolume = useCallback((vol: number) => {
    setMovieVolumeState(Math.max(0, Math.min(1, vol)));
  }, []);

  const setCallVolume = useCallback((vol: number) => {
    setCallVolumeState(Math.max(0, Math.min(1, vol)));
  }, []);

  const remoteAudioLevel = useStreamAudioLevel(call.remoteStream, Boolean(call.remoteStream));
  const localAudioLevel = useStreamAudioLevel(call.localStream, call.micOn);

  const refreshStreak = useCallback(async () => {
    if (!user?.id || !room?.id) {
      setStreakData(null);
      return;
    }
    try {
      const data = await apiRequest<StreakData>('/api/streaks');
      setStreakData(data);
    } catch {
      // Ignore
    }
  }, [room?.id, user?.id]);

  // Load initial chat messages & streak when entering a room
  useEffect(() => {
    if (!user?.id || !room?.id) {
      setMessages([]);
      setStreakData(null);
      return;
    }
    apiRequest<{ messages: ChatMessage[] }>('/api/chat/messages')
      .then((res) => setMessages(res.messages))
      .catch(() => {});
    void refreshStreak();
  }, [refreshStreak, room?.id, user?.id]);

  useEffect(() => {
    if (room?.ambiencePreset) {
      setAmbiencePreset(room.ambiencePreset);
    }
  }, [room?.ambiencePreset, setAmbiencePreset]);

  // Connect Socket.IO when authenticated
  useEffect(() => {
    const token = getStoredToken();
    if (!user?.id || !token) {
      setSocket(null);
      setSocketConnected(false);
      return;
    }

    const s = connectSocket(token);
    setSocket(s);

    const measureClock = () => {
      const t0 = Date.now();
      s.emit('time:ping', t0, (res: { clientSentAt: number; serverTime: number }) => {
        const t1 = Date.now();
        const rtt = t1 - res.clientSentAt;
        const estimatedServerNow = res.serverTime + rtt / 2;
        setServerClockOffsetMs(estimatedServerNow - t1);
      });
    };

    const onConnect = () => {
      setSocketConnected(true);
      measureClock();
      if (room?.id) {
        s.emit('room:join', { roomId: room.id });
      }
    };

    const onDisconnect = () => {
      setSocketConnected(false);
    };

    const onSnapshot = (snap: {
      presence: PresenceMember[];
      watch: {
        mode: 'local' | 'youtube' | 'online';
        youtube: YoutubeWatchState;
        local: LocalMovieWatchState;
        online?: OnlineWatchState;
      };
      musicLounge?: MusicLoungeState;
      games?: GamesSnapshot;
      dateNight: {
        ambiencePreset: AmbiencePreset;
        timerRunning: boolean;
        timerStartedAt: number | null;
        timerAccumulatedSeconds: number;
        activeSessionId: string | null;
        game: DateNightGameState;
        handHold: HandHoldState;
      };
    }) => {
      setPresence(snap.presence || []);
      setWatchModeState(snap.watch.mode);
      setYoutubeState(snap.watch.youtube);
      setLocalMovieState(snap.watch.local);
      if (snap.watch.online) setOnlineState(snap.watch.online);
      if (snap.musicLounge) setMusicLounge(snap.musicLounge);
      if (snap.games) setGames(snap.games);
      setHandHold(snap.dateNight.handHold);
      setDateGame(snap.dateNight.game);
      setDateTimer({
        timerRunning: snap.dateNight.timerRunning,
        timerStartedAt: snap.dateNight.timerStartedAt,
        timerAccumulatedSeconds: snap.dateNight.timerAccumulatedSeconds,
        activeSessionId: snap.dateNight.activeSessionId,
      });
      if (snap.dateNight.ambiencePreset) {
        setAmbiencePreset(snap.dateNight.ambiencePreset);
      }
    };

    const onPresence = (list: PresenceMember[]) => {
      setPresence(list);
      if (room && list.length > room.members.length) {
        void refreshMe();
      }
    };

    const onWatchMode = (payload: { mode: 'local' | 'youtube' | 'online' }) => setWatchModeState(payload.mode);
    const onYoutubeLoaded = (yt: YoutubeWatchState) => {
      setWatchModeState('youtube');
      setYoutubeState(yt);
    };
    const onYoutubeSync = (yt: YoutubeWatchState) => setYoutubeState(yt);
    const onYoutubeQueue = (payload: { queue: YoutubeQueueItem[] }) => {
      setYoutubeState((prev) => ({ ...prev, queue: payload.queue }));
    };

    const onLocalAnnounced = (localState: LocalMovieWatchState) => {
      setWatchModeState('local');
      setLocalMovieState(localState);
    };
    const onLocalSync = (localState: LocalMovieWatchState) => setLocalMovieState(localState);
    const onLocalSubtitles = (payload: { subtitleName: string | null; subtitleVtt: string | null }) => {
      setLocalMovieState((prev) => ({
        ...prev,
        subtitleName: payload.subtitleName,
        subtitleVtt: payload.subtitleVtt,
      }));
    };

    const onOnlineLoaded = (online: OnlineWatchState) => {
      setWatchModeState('online');
      setOnlineState(online);
    };
    const onOnlineSync = (online: OnlineWatchState) => setOnlineState(online);

    const onLoungeLoaded = (ml: MusicLoungeState) => setMusicLounge(ml);
    const onLoungeSync = (ml: MusicLoungeState) => setMusicLounge(ml);
    const onLoungeQueue = (payload: { queue: MusicLoungeState['queue'] }) => {
      setMusicLounge((prev) => ({ ...prev, queue: payload.queue }));
    };
    const onLoungeVibe = (evt: LoungeVibeEvent) => {
      setLoungeVibes((prev) => [...prev.slice(-10), evt]);
      window.setTimeout(() => {
        setLoungeVibes((prev) => prev.filter((v) => v.id !== evt.id));
      }, 3200);
    };

    const onGamesState = (snapshot: GamesSnapshot) => setGames(snapshot);
    const onStreakUpdated = (data: StreakData) => setStreakData(data);
    const onStreakNudge = (evt: { fromUserId: string; message: string; sentAt: number }) => {
      if (evt.fromUserId !== user.id && soundEnabledRef.current) {
        romanticAudio.playRomanticChime('heart');
      }
      setStreakNudge({ message: evt.message, sentAt: evt.sentAt });
      window.setTimeout(() => setStreakNudge(null), 5000);
    };

    const onChatMessage = (msg: ChatMessage) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
      if (msg.senderId !== user.id) {
        setUnreadCount((c) => c + 1);
        setPartnerTyping(false);
      }
    };

    const onChatTyping = (payload: { userId: string; isTyping: boolean }) => {
      if (payload.userId === user.id) return;
      setPartnerTyping(payload.isTyping);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      if (payload.isTyping) {
        typingTimeoutRef.current = window.setTimeout(() => setPartnerTyping(false), 3500);
      }
    };

    const onChatReadAck = (payload: { readerId: string; readAt: string }) => {
      if (payload.readerId === user.id) return;
      setMessages((prev) =>
        prev.map((m) => (m.senderId === user.id && !m.readAt ? { ...m, readAt: payload.readAt } : m)),
      );
    };

    const onRomanticBurst = (evt: RomanticBurstEvent) => {
      setBursts((prev) => [...prev.slice(-14), evt]);
      if (soundEnabledRef.current) {
        romanticAudio.playRomanticChime(evt.kind);
      }
      window.setTimeout(() => {
        setBursts((prev) => prev.filter((b) => b.id !== evt.id));
      }, 4200);
    };

    const onHandHoldState = (state: HandHoldState) => {
      setHandHold((prev) => {
        if (prev.holders.length < 2 && state.holders.length >= 2 && soundEnabledRef.current) {
          romanticAudio.playRomanticChime('handhold');
        }
        return state;
      });
    };

    const onAmbienceUpdated = (payload: { ambiencePreset: AmbiencePreset }) => {
      setAmbiencePreset(payload.ambiencePreset);
    };

    const onDateTimer = (timer: DateTimerState) => setDateTimer(timer);
    const onDateGame = (game: DateNightGameState) => setDateGame(game);

    const onMusicSync = (payload: {
      sharedMode: boolean;
      trackId: string;
      isPlaying: boolean;
      ambienceId: string | null;
      updatedBy: string | null;
    }) => {
      if (payload.updatedBy === user.id) return;
      applyRemoteMusicSync(payload);
    };

    s.on('connect', onConnect);
    s.on('disconnect', onDisconnect);
    s.on('room:snapshot', onSnapshot);
    s.on('room:presence', onPresence);
    s.on('watch:mode', onWatchMode);
    s.on('youtube:loaded', onYoutubeLoaded);
    s.on('youtube:sync', onYoutubeSync);
    s.on('youtube:queue', onYoutubeQueue);
    s.on('local:announced', onLocalAnnounced);
    s.on('local:sync', onLocalSync);
    s.on('local:subtitles', onLocalSubtitles);
    s.on('online:loaded', onOnlineLoaded);
    s.on('online:sync', onOnlineSync);
    s.on('music-lounge:loaded', onLoungeLoaded);
    s.on('music-lounge:sync', onLoungeSync);
    s.on('music-lounge:queue', onLoungeQueue);
    s.on('music-lounge:vibe', onLoungeVibe);
    s.on('games:state', onGamesState);
    s.on('streak:updated', onStreakUpdated);
    s.on('streak:nudge', onStreakNudge);
    s.on('chat:message', onChatMessage);
    s.on('chat:typing', onChatTyping);
    s.on('chat:read-ack', onChatReadAck);
    s.on('romantic:burst', onRomanticBurst);
    s.on('handhold:state', onHandHoldState);
    s.on('ambience:updated', onAmbienceUpdated);
    s.on('datenight:timer', onDateTimer);
    s.on('datenight:game-state', onDateGame);
    s.on('music:sync', onMusicSync);

    if (s.connected) onConnect();
    const clockInterval = window.setInterval(measureClock, 30000);

    return () => {
      clearInterval(clockInterval);
      s.off('connect', onConnect);
      s.off('disconnect', onDisconnect);
      s.off('room:snapshot', onSnapshot);
      s.off('room:presence', onPresence);
      s.off('watch:mode', onWatchMode);
      s.off('youtube:loaded', onYoutubeLoaded);
      s.off('youtube:sync', onYoutubeSync);
      s.off('youtube:queue', onYoutubeQueue);
      s.off('local:announced', onLocalAnnounced);
      s.off('local:sync', onLocalSync);
      s.off('local:subtitles', onLocalSubtitles);
      s.off('online:loaded', onOnlineLoaded);
      s.off('online:sync', onOnlineSync);
      s.off('music-lounge:loaded', onLoungeLoaded);
      s.off('music-lounge:sync', onLoungeSync);
      s.off('music-lounge:queue', onLoungeQueue);
      s.off('music-lounge:vibe', onLoungeVibe);
      s.off('games:state', onGamesState);
      s.off('streak:updated', onStreakUpdated);
      s.off('streak:nudge', onStreakNudge);
      s.off('chat:message', onChatMessage);
      s.off('chat:typing', onChatTyping);
      s.off('chat:read-ack', onChatReadAck);
      s.off('romantic:burst', onRomanticBurst);
      s.off('handhold:state', onHandHoldState);
      s.off('ambience:updated', onAmbienceUpdated);
      s.off('datenight:timer', onDateTimer);
      s.off('datenight:game-state', onDateGame);
      s.off('music:sync', onMusicSync);
    };
  }, [applyRemoteMusicSync, refreshMe, room, setAmbiencePreset, user?.id]);

  useEffect(() => {
    if (socket?.connected && room?.id) {
      socket.emit('room:join', { roomId: room.id });
    }
  }, [room?.id, socket]);

  const setWatchMode = useCallback(
    (mode: 'local' | 'youtube' | 'online') => {
      setWatchModeState(mode);
      socket?.emit('watch:mode', { mode });
    },
    [socket],
  );

  const sendChatMessage = useCallback(
    async (payload: {
      type: 'text' | 'gif' | 'image' | 'voice' | 'romantic';
      content: string;
      mediaUrl?: string;
      mediaDuration?: number;
    }) => {
      if (!socket) throw new Error('Not connected to room');
      await new Promise<void>((resolve, reject) => {
        socket.emit('chat:send', payload, (res: { ok: boolean; error?: string }) => {
          if (res?.ok) resolve();
          else reject(new Error(res?.error || 'Failed to send message'));
        });
      });
    },
    [socket],
  );

  const emitTyping = useCallback(
    (isTyping: boolean) => {
      socket?.emit('chat:typing', { isTyping });
    },
    [socket],
  );

  const markChatRead = useCallback(() => {
    setUnreadCount(0);
    socket?.emit('chat:read');
  }, [socket]);

  const sendRomantic = useCallback(
    (kind: RomanticKind) => {
      socket?.emit('romantic:send', { kind });
    },
    [socket],
  );

  const toggleHoldHands = useCallback(
    (holding: boolean) => {
      socket?.emit('handhold:update', { holding });
    },
    [socket],
  );

  const updateRoomAmbience = useCallback(
    (preset: AmbiencePreset) => {
      setAmbiencePreset(preset);
      socket?.emit('ambience:update', { ambiencePreset: preset });
    },
    [setAmbiencePreset, socket],
  );

  const emitMusicSync = useCallback(
    (override?: Partial<{ sharedMode: boolean; trackId: string; isPlaying: boolean; ambienceId: string | null }>) => {
      const nextShared = override?.sharedMode ?? sharedMusicMode;
      if (!nextShared || !socket) return;
      socket.emit('music:sync', {
        sharedMode: nextShared,
        trackId: override?.trackId ?? musicTrackId,
        isPlaying: override?.isPlaying ?? musicPlaying,
        currentTime: 0,
        ambienceId: override?.ambienceId !== undefined ? override.ambienceId : ambienceSound,
      });
    },
    [ambienceSound, musicPlaying, musicTrackId, sharedMusicMode, socket],
  );

  return (
    <RoomContext.Provider
      value={{
        socket,
        socketConnected,
        serverClockOffsetMs,
        presence,
        partner,
        partnerOnline,
        watchMode,
        setWatchMode,
        youtubeState,
        localMovieState,
        onlineState,
        movieVolume,
        setMovieVolume,
        callVolume,
        setCallVolume,
        musicLounge,
        loungeVibes,
        games,
        streakData,
        refreshStreak,
        streakNudge,
        messages,
        partnerTyping,
        unreadCount,
        markChatRead,
        sendChatMessage,
        emitTyping,
        bursts,
        sendRomantic,
        handHold,
        toggleHoldHands,
        handHoldModalOpen,
        setHandHoldModalOpen,
        dateTimer,
        dateGame,
        call,
        remoteAudioLevel,
        localAudioLevel,
        callMinimized,
        setCallMinimized,
        updateRoomAmbience,
        emitMusicSync,
      }}
    >
      {/* Immortal top-level audio playback for partner call stream across all tabs & minimized states */}
      <audio ref={remoteAudioRef} autoPlay playsInline data-persistent-call-audio="true" className="hidden" />
      {children}
    </RoomContext.Provider>
  );
}

export function useRoom() {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error('useRoom must be used within RoomProvider');
  return ctx;
}
