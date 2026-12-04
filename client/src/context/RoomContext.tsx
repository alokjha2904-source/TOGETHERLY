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
  LocalMovieWatchState,
  PresenceMember,
  RomanticBurstEvent,
  RomanticKind,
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

interface RoomContextValue {
  socket: Socket | null;
  socketConnected: boolean;
  serverClockOffsetMs: number;
  presence: PresenceMember[];
  partner: PresenceMember | null;
  partnerOnline: boolean;
  watchMode: 'local' | 'youtube';
  setWatchMode: (mode: 'local' | 'youtube') => void;
  youtubeState: YoutubeWatchState;
  localMovieState: LocalMovieWatchState;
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
  isPlaying: false,
  currentTime: 0,
  playbackRate: 1,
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
  const [watchMode, setWatchModeState] = useState<'local' | 'youtube'>('youtube');
  const [youtubeState, setYoutubeState] = useState<YoutubeWatchState>(DEFAULT_YOUTUBE_STATE);
  const [localMovieState, setLocalMovieState] = useState<LocalMovieWatchState>(DEFAULT_LOCAL_STATE);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [bursts, setBursts] = useState<RomanticBurstEvent[]>([]);
  const [handHold, setHandHold] = useState<HandHoldState>({ holders: [], connectedSince: null });
  const [handHoldModalOpen, setHandHoldModalOpen] = useState(false);
  const [dateTimer, setDateTimer] = useState<DateTimerState>({
    timerRunning: false,
    timerStartedAt: null,
    timerAccumulatedSeconds: 0,
    activeSessionId: null,
  });
  const [dateGame, setDateGame] = useState<DateNightGameState>(DEFAULT_GAME_STATE);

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

  // Load initial chat messages when entering a room
  useEffect(() => {
    if (!user?.id || !room?.id) {
      setMessages([]);
      return;
    }
    apiRequest<{ messages: ChatMessage[] }>('/api/chat/messages')
      .then((res) => setMessages(res.messages))
      .catch(() => {});
  }, [room?.id, user?.id]);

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
      watch: { mode: 'local' | 'youtube'; youtube: YoutubeWatchState; local: LocalMovieWatchState };
      music: { sharedMode: boolean; trackId: string; isPlaying: boolean; ambienceId: string | null };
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
      // Refresh room members if a partner just joined for the first time
      if (room && list.length > room.members.length) {
        void refreshMe();
      }
    };

    const onWatchMode = (payload: { mode: 'local' | 'youtube' }) => {
      setWatchModeState(payload.mode);
    };

    const onYoutubeLoaded = (yt: YoutubeWatchState) => {
      setWatchModeState('youtube');
      setYoutubeState(yt);
    };

    const onYoutubeSync = (yt: YoutubeWatchState) => {
      setYoutubeState(yt);
    };

    const onYoutubeQueue = (payload: { queue: YoutubeQueueItem[] }) => {
      setYoutubeState((prev) => ({ ...prev, queue: payload.queue }));
    };

    const onLocalAnnounced = (localState: LocalMovieWatchState) => {
      setWatchModeState('local');
      setLocalMovieState(localState);
    };

    const onLocalSync = (localState: LocalMovieWatchState) => {
      setLocalMovieState(localState);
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

  // Ensure joining room when room?.id changes after socket connected
  useEffect(() => {
    if (socket?.connected && room?.id) {
      socket.emit('room:join', { roomId: room.id });
    }
  }, [room?.id, socket]);

  const setWatchMode = useCallback(
    (mode: 'local' | 'youtube') => {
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
        updateRoomAmbience,
        emitMusicSync,
      }}
    >
      {children}
    </RoomContext.Provider>
  );
}

export function useRoom() {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error('useRoom must be used within RoomProvider');
  return ctx;
}
