import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { getPrisma } from '../db/prisma.js';
import { verifyAuthToken } from '../middleware/auth.js';
import { env, isOriginAllowed } from '../config/env.js';
import {
  createInitialGamesState,
  registerGameSocketHandlers,
  serializeGamesForUser,
  type RoomGamesState,
} from './games.js';
import { BOLLYWOOD_STATIONS, type BollywoodTrack } from '../utils/bollywoodCatalog.js';

interface QueueItem {
  videoId: string;
  title: string;
  thumbnailUrl?: string | null;
  addedBy?: string;
}

interface RoomLiveState {
  onlineUsers: Map<string, { socketIds: Set<string>; displayName: string; avatarUrl: string | null; locationLabel: string | null; cameraOn: boolean; micOn: boolean; activeView: string }>;
  handHolders: Set<string>;
  handHoldSince: number | null;
  watch: {
    mode: 'local' | 'youtube' | 'online';
    youtube: {
      videoId: string | null;
      title: string | null;
      queue: QueueItem[];
      isPlaying: boolean;
      currentTime: number;
      playbackRate: number;
      serverTimestamp: number;
      updatedBy: string | null;
    };
    local: {
      fileId: string | null;
      fileName: string | null;
      fileSize: number;
      mimeType: string | null;
      duration: number;
      hostUserId: string | null;
      streamMode: 'datachannel' | 'mediastream' | 'dualfile';
      subtitleName: string | null;
      subtitleVtt: string | null;
      isPlaying: boolean;
      currentTime: number;
      playbackRate: number;
      serverTimestamp: number;
      updatedBy: string | null;
    };
    online: {
      sourceUrl: string | null;
      resolvedUrl: string | null;
      provider: 'youtube' | 'vimeo' | 'dailymotion' | 'twitch' | 'hls' | 'html5' | 'webpage';
      streamType: 'embed-api' | 'hls' | 'html5' | 'webpage';
      videoId: string | null;
      channelName: string | null;
      title: string | null;
      posterUrl: string | null;
      iframeLikelyBlocked: boolean;
      note: string | null;
      isPlaying: boolean;
      currentTime: number;
      playbackRate: number;
      countdownTargetAt: number | null;
      serverTimestamp: number;
      updatedBy: string | null;
    };
  };
  music: {
    sharedMode: boolean;
    trackId: string;
    isPlaying: boolean;
    currentTime: number;
    ambienceId: string | null;
    serverTimestamp: number;
    updatedBy: string | null;
  };
  musicLounge: {
    stationId: string;
    currentTrack: BollywoodTrack | null;
    queue: BollywoodTrack[];
    isPlaying: boolean;
    currentTime: number;
    serverTimestamp: number;
    updatedBy: string | null;
  };
  games: RoomGamesState;
  dateNight: {
    ambiencePreset: string;
    timerRunning: boolean;
    timerStartedAt: number | null;
    timerAccumulatedSeconds: number;
    activeSessionId: string | null;
    game: {
      category: string;
      promptId: string | null;
      promptText: string | null;
      subtype?: string | null;
      optionA?: string | null;
      optionB?: string | null;
      answers: Record<string, string>;
      revealed: boolean;
    };
  };
}

const roomStates = new Map<string, RoomLiveState>();

function getOrCreateRoomState(roomId: string, dbRoom?: { ambiencePreset: string; currentVideoId: string | null; currentVideoTitle: string | null; youtubeQueue: unknown }): RoomLiveState {
  let state = roomStates.get(roomId);
  if (!state) {
    const queue = Array.isArray(dbRoom?.youtubeQueue) ? (dbRoom.youtubeQueue as QueueItem[]) : [];
    state = {
      onlineUsers: new Map(),
      handHolders: new Set(),
      handHoldSince: null,
      watch: {
        mode: 'youtube',
        youtube: {
          videoId: dbRoom?.currentVideoId || null,
          title: dbRoom?.currentVideoTitle || null,
          queue,
          isPlaying: false,
          currentTime: 0,
          playbackRate: 1,
          serverTimestamp: Date.now(),
          updatedBy: null,
        },
        local: {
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
        },
        online: {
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
        },
      },
      music: {
        sharedMode: true,
        trackId: 'moonlight-piano',
        isPlaying: false,
        currentTime: 0,
        ambienceId: null,
        serverTimestamp: Date.now(),
        updatedBy: null,
      },
      musicLounge: {
        stationId: BOLLYWOOD_STATIONS[0].id,
        currentTrack: BOLLYWOOD_STATIONS[0].tracks[0],
        queue: BOLLYWOOD_STATIONS[0].tracks.slice(1),
        isPlaying: false,
        currentTime: 0,
        serverTimestamp: Date.now(),
        updatedBy: null,
      },
      games: createInitialGamesState(),
      dateNight: {
        ambiencePreset: dbRoom?.ambiencePreset || 'pink-sunset',
        timerRunning: false,
        timerStartedAt: null,
        timerAccumulatedSeconds: 0,
        activeSessionId: null,
        game: {
          category: 'questions',
          promptId: null,
          promptText: null,
          answers: {},
          revealed: false,
        },
      },
    };
    roomStates.set(roomId, state);
  }
  return state;
}

function serializePresence(state: RoomLiveState) {
  return Array.from(state.onlineUsers.entries()).map(([userId, info]) => ({
    userId,
    displayName: info.displayName,
    avatarUrl: info.avatarUrl,
    locationLabel: info.locationLabel,
    cameraOn: info.cameraOn,
    micOn: info.micOn,
    activeView: info.activeView,
    online: info.socketIds.size > 0,
  }));
}

function serializeRoomSnapshot(state: RoomLiveState, userId: string) {
  return {
    presence: serializePresence(state),
    watch: state.watch,
    music: state.music,
    musicLounge: state.musicLounge,
    games: serializeGamesForUser(state.games, userId),
    dateNight: {
      ...state.dateNight,
      handHold: {
        holders: Array.from(state.handHolders),
        connectedSince: state.handHoldSince,
      },
    },
  };
}

export function setupSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        // Fine-grained host check happens in allowRequest below
        if (!origin || isOriginAllowed(origin, undefined)) {
          callback(null, true);
        } else {
          callback(null, true);
        }
      },
      credentials: true,
    },
    allowRequest: (req, callback) => {
      const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
      const host = typeof req.headers.host === 'string' ? req.headers.host : undefined;
      if (isOriginAllowed(origin, host)) {
        callback(null, true);
      } else {
        callback('Origin not allowed', false);
      }
    },
    maxHttpBufferSize: 5e6,
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token || typeof token !== 'string') {
        next(new Error('Authentication required'));
        return;
      }

      const payload = verifyAuthToken(token);
      const prisma = getPrisma();
      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: {
          id: true,
          displayName: true,
          avatarUrl: true,
          locationLabel: true,
          roomId: true,
        },
      });

      if (!user) {
        next(new Error('Invalid session'));
        return;
      }

      socket.data.user = user;
      next();
    } catch {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const authUser = socket.data.user as {
      id: string;
      displayName: string;
      avatarUrl: string | null;
      locationLabel: string | null;
      roomId: string | null;
    };

    const joinAuthorizedRoom = async (requestedRoomId?: string) => {
      const prisma = getPrisma();
      const freshUser = await prisma.user.findUnique({
        where: { id: authUser.id },
        select: {
          id: true,
          displayName: true,
          avatarUrl: true,
          locationLabel: true,
          roomId: true,
        },
      });

      if (!freshUser?.roomId) {
        return null;
      }
      if (requestedRoomId && requestedRoomId !== freshUser.roomId) {
        socket.emit('room:error', { error: 'Unauthorized room access' });
        return null;
      }

      const room = await prisma.room.findUnique({
        where: { id: freshUser.roomId },
        include: { members: { select: { id: true } } },
      });

      if (!room || !room.members.some((m) => m.id === freshUser.id) || room.members.length > 2) {
        socket.emit('room:error', { error: 'Room authorization failed' });
        return null;
      }

      // Leave any old room sockets if switching
      for (const existingRoom of socket.rooms) {
        if (existingRoom !== socket.id && existingRoom !== room.id) {
          socket.leave(existingRoom);
        }
      }

      socket.data.activeRoomId = room.id;
      socket.join(room.id);

      const state = getOrCreateRoomState(room.id, room);
      const existing = state.onlineUsers.get(freshUser.id);
      if (existing) {
        existing.socketIds.add(socket.id);
        existing.displayName = freshUser.displayName;
        existing.avatarUrl = freshUser.avatarUrl;
        existing.locationLabel = freshUser.locationLabel;
      } else {
        state.onlineUsers.set(freshUser.id, {
          socketIds: new Set([socket.id]),
          displayName: freshUser.displayName,
          avatarUrl: freshUser.avatarUrl,
          locationLabel: freshUser.locationLabel,
          cameraOn: false,
          micOn: false,
          activeView: 'room',
        });
      }

      await prisma.user.update({
        where: { id: freshUser.id },
        data: { lastActiveAt: new Date() },
      });

      socket.emit('room:snapshot', serializeRoomSnapshot(state, freshUser.id));
      io.to(room.id).emit('room:presence', serializePresence(state));
      return { roomId: room.id, state };
    };

    // Auto-join if already in a room
    void joinAuthorizedRoom();

    socket.on('room:join', async (payload?: { roomId?: string }) => {
      await joinAuthorizedRoom(payload?.roomId);
    });

    socket.on('time:ping', (clientSentAt: number, ack?: (data: { clientSentAt: number; serverTime: number }) => void) => {
      if (typeof ack === 'function') {
        ack({ clientSentAt, serverTime: Date.now() });
      }
    });

    socket.on('presence:update', (payload: { cameraOn?: boolean; micOn?: boolean; activeView?: string }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;
      const userEntry = state.onlineUsers.get(authUser.id);
      if (!userEntry) return;

      if (payload.cameraOn !== undefined) userEntry.cameraOn = Boolean(payload.cameraOn);
      if (payload.micOn !== undefined) userEntry.micOn = Boolean(payload.micOn);
      if (payload.activeView !== undefined) userEntry.activeView = String(payload.activeView);

      io.to(roomId).emit('room:presence', serializePresence(state));
    });

    // ============ WEBRTC SIGNALING (LIVE CALL & LOCAL MOVIE CHANNEL) ============
    socket.on('rtc:offer', (payload: { channel: 'call' | 'movie'; sdp: unknown }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      socket.to(roomId).emit('rtc:offer', {
        fromUserId: authUser.id,
        channel: payload.channel,
        sdp: payload.sdp,
      });
    });

    socket.on('rtc:answer', (payload: { channel: 'call' | 'movie'; sdp: unknown }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      socket.to(roomId).emit('rtc:answer', {
        fromUserId: authUser.id,
        channel: payload.channel,
        sdp: payload.sdp,
      });
    });

    socket.on('rtc:ice-candidate', (payload: { channel: 'call' | 'movie'; candidate: unknown }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      socket.to(roomId).emit('rtc:ice-candidate', {
        fromUserId: authUser.id,
        channel: payload.channel,
        candidate: payload.candidate,
      });
    });

    socket.on('rtc:call-intent', (payload: { action: 'ready' | 'hangup' | 'media-state'; cameraOn?: boolean; micOn?: boolean }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (state) {
        const entry = state.onlineUsers.get(authUser.id);
        if (entry) {
          if (payload.cameraOn !== undefined) entry.cameraOn = payload.cameraOn;
          if (payload.micOn !== undefined) entry.micOn = payload.micOn;
          io.to(roomId).emit('room:presence', serializePresence(state));
        }
      }
      socket.to(roomId).emit('rtc:call-intent', {
        fromUserId: authUser.id,
        ...payload,
      });
    });

    // ============ WATCH TOGETHER: MODE, LOCAL MOVIE, YOUTUBE, ONLINE ============
    socket.on('watch:mode', (payload: { mode: 'local' | 'youtube' | 'online' }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      state.watch.mode =
        payload.mode === 'local' ? 'local' : payload.mode === 'online' ? 'online' : 'youtube';
      io.to(roomId).emit('watch:mode', { mode: state.watch.mode, updatedBy: authUser.id });
    });

    socket.on('local:announce', (payload: {
      fileId: string;
      fileName: string;
      fileSize: number;
      mimeType: string;
      duration: number;
      streamMode: 'datachannel' | 'mediastream' | 'dualfile';
    }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      state.watch.mode = 'local';
      state.watch.local = {
        fileId: payload.fileId,
        fileName: payload.fileName,
        fileSize: payload.fileSize,
        mimeType: payload.mimeType,
        duration: payload.duration || 0,
        hostUserId: authUser.id,
        streamMode: payload.streamMode || 'datachannel',
        subtitleName: null,
        subtitleVtt: null,
        isPlaying: false,
        currentTime: 0,
        playbackRate: 1,
        serverTimestamp: Date.now(),
        updatedBy: authUser.id,
      };
      io.to(roomId).emit('local:announced', state.watch.local);
    });

    socket.on('local:subtitles', (payload: { subtitleName: string | null; subtitleVtt: string | null }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      const trimmedVtt = payload.subtitleVtt ? String(payload.subtitleVtt).slice(0, 1_200_000) : null;
      state.watch.local.subtitleName = payload.subtitleName ? String(payload.subtitleName).slice(0, 140) : null;
      state.watch.local.subtitleVtt = trimmedVtt;
      io.to(roomId).emit('local:subtitles', {
        subtitleName: state.watch.local.subtitleName,
        subtitleVtt: state.watch.local.subtitleVtt,
        updatedBy: authUser.id,
      });
    });

    socket.on('local:sync', (payload: {
      isPlaying: boolean;
      currentTime: number;
      playbackRate: number;
      action: 'play' | 'pause' | 'seek' | 'rate' | 'heartbeat';
    }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      state.watch.local.isPlaying = Boolean(payload.isPlaying);
      state.watch.local.currentTime = Number(payload.currentTime || 0);
      state.watch.local.playbackRate = Number(payload.playbackRate || 1);
      state.watch.local.serverTimestamp = Date.now();
      state.watch.local.updatedBy = authUser.id;

      socket.to(roomId).emit('local:sync', {
        ...state.watch.local,
        action: payload.action,
      });
    });

    socket.on('youtube:load', async (payload: { videoId: string; title: string }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      state.watch.mode = 'youtube';
      state.watch.youtube.videoId = payload.videoId;
      state.watch.youtube.title = payload.title;
      state.watch.youtube.isPlaying = true;
      state.watch.youtube.currentTime = 0;
      state.watch.youtube.playbackRate = 1;
      state.watch.youtube.serverTimestamp = Date.now();
      state.watch.youtube.updatedBy = authUser.id;

      try {
        const prisma = getPrisma();
        await prisma.room.update({
          where: { id: roomId },
          data: {
            currentVideoId: payload.videoId,
            currentVideoTitle: payload.title,
          },
        });
      } catch {
        // Non-fatal persistence update
      }

      io.to(roomId).emit('youtube:loaded', state.watch.youtube);
    });

    socket.on('youtube:sync', (payload: {
      isPlaying: boolean;
      currentTime: number;
      playbackRate: number;
      action: 'play' | 'pause' | 'seek' | 'rate' | 'heartbeat';
    }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      state.watch.youtube.isPlaying = Boolean(payload.isPlaying);
      state.watch.youtube.currentTime = Number(payload.currentTime || 0);
      state.watch.youtube.playbackRate = Number(payload.playbackRate || 1);
      state.watch.youtube.serverTimestamp = Date.now();
      state.watch.youtube.updatedBy = authUser.id;

      socket.to(roomId).emit('youtube:sync', {
        ...state.watch.youtube,
        action: payload.action,
      });
    });

    socket.on('youtube:queue-update', async (payload: { queue: QueueItem[] }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      const cleanQueue = Array.isArray(payload.queue) ? payload.queue.slice(0, 30) : [];
      state.watch.youtube.queue = cleanQueue;

      try {
        const prisma = getPrisma();
        await prisma.room.update({
          where: { id: roomId },
          data: { youtubeQueue: cleanQueue as unknown as object },
        });
      } catch {
        // Non-fatal
      }

      io.to(roomId).emit('youtube:queue', { queue: cleanQueue, updatedBy: authUser.id });
    });

    socket.on('online:load', (payload: {
      originalUrl: string;
      resolvedUrl: string;
      provider: 'youtube' | 'vimeo' | 'dailymotion' | 'twitch' | 'hls' | 'html5' | 'webpage';
      streamType: 'embed-api' | 'hls' | 'html5' | 'webpage';
      videoId?: string | null;
      channelName?: string | null;
      title?: string | null;
      posterUrl?: string | null;
      iframeLikelyBlocked?: boolean;
      note?: string | null;
    }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      state.watch.mode = 'online';
      state.watch.online = {
        sourceUrl: payload.originalUrl || payload.resolvedUrl,
        resolvedUrl: payload.resolvedUrl,
        provider: payload.provider || 'webpage',
        streamType: payload.streamType || 'webpage',
        videoId: payload.videoId || null,
        channelName: payload.channelName || null,
        title: payload.title || payload.originalUrl,
        posterUrl: payload.posterUrl || null,
        iframeLikelyBlocked: Boolean(payload.iframeLikelyBlocked),
        note: payload.note || null,
        isPlaying: payload.streamType === 'hls' || payload.streamType === 'html5' || payload.streamType === 'embed-api',
        currentTime: 0,
        playbackRate: 1,
        countdownTargetAt: null,
        serverTimestamp: Date.now(),
        updatedBy: authUser.id,
      };
      io.to(roomId).emit('online:loaded', state.watch.online);
    });

    socket.on('online:sync', (payload: {
      isPlaying: boolean;
      currentTime: number;
      playbackRate?: number;
      countdownTargetAt?: number | null;
      action: 'play' | 'pause' | 'seek' | 'rate' | 'heartbeat' | 'tap-sync' | 'countdown';
    }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      state.watch.online.isPlaying = Boolean(payload.isPlaying);
      state.watch.online.currentTime = Number(payload.currentTime || 0);
      state.watch.online.playbackRate = Number(payload.playbackRate || 1);
      state.watch.online.countdownTargetAt =
        payload.action === 'countdown' ? Date.now() + 2600 : null;
      state.watch.online.serverTimestamp = Date.now();
      state.watch.online.updatedBy = authUser.id;

      if (payload.action === 'countdown' || payload.action === 'tap-sync') {
        io.to(roomId).emit('online:sync', {
          ...state.watch.online,
          action: payload.action,
        });
      } else {
        socket.to(roomId).emit('online:sync', {
          ...state.watch.online,
          action: payload.action,
        });
      }
    });

    // ============ REAL-TIME CHAT ============
    socket.on('chat:send', async (payload: {
      type: 'text' | 'gif' | 'image' | 'voice' | 'romantic';
      content: string;
      mediaUrl?: string;
      mediaDuration?: number;
    }, ack?: (res: { ok: boolean; message?: unknown; error?: string }) => void) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) {
        ack?.({ ok: false, error: 'Join a private room first' });
        return;
      }

      try {
        const prisma = getPrisma();
        const message = await prisma.message.create({
          data: {
            roomId,
            senderId: authUser.id,
            type: payload.type || 'text',
            content: String(payload.content || '').slice(0, 4000),
            mediaUrl: payload.mediaUrl || null,
            mediaDuration: payload.mediaDuration ?? null,
          },
          include: {
            sender: {
              select: { id: true, displayName: true, avatarUrl: true },
            },
          },
        });

        await prisma.user.update({
          where: { id: authUser.id },
          data: { lastActiveAt: new Date() },
        });

        io.to(roomId).emit('chat:message', message);
        ack?.({ ok: true, message });
      } catch (err) {
        console.error('[Socket Chat Send]', err);
        ack?.({ ok: false, error: 'Failed to deliver message' });
      }
    });

    socket.on('chat:typing', (payload: { isTyping: boolean }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      socket.to(roomId).emit('chat:typing', {
        userId: authUser.id,
        displayName: authUser.displayName,
        isTyping: Boolean(payload.isTyping),
      });
    });

    socket.on('chat:read', async () => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      try {
        const prisma = getPrisma();
        const now = new Date();
        const result = await prisma.message.updateMany({
          where: {
            roomId,
            senderId: { not: authUser.id },
            readAt: null,
          },
          data: { readAt: now },
        });
        if (result.count > 0) {
          io.to(roomId).emit('chat:read-ack', {
            readerId: authUser.id,
            readAt: now.toISOString(),
          });
        }
      } catch {
        // Ignore read update error
      }
    });

    // ============ ROMANTIC INTERACTIONS & HAND-HOLDING ============
    socket.on('romantic:send', async (payload: { kind: 'heart' | 'kiss' | 'hug' | 'love' | 'sparkles' }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;

      const kind = payload.kind || 'heart';
      try {
        const prisma = getPrisma();
        await prisma.room.update({
          where: { id: roomId },
          data: { totalHeartsSent: { increment: 1 } },
        });
      } catch {
        // Non-fatal
      }

      io.to(roomId).emit('romantic:burst', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind,
        fromUserId: authUser.id,
        fromName: authUser.displayName,
        sentAt: Date.now(),
      });
    });

    socket.on('handhold:update', (payload: { holding: boolean }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      if (payload.holding) {
        state.handHolders.add(authUser.id);
        if (state.handHolders.size >= 2 && !state.handHoldSince) {
          state.handHoldSince = Date.now();
        }
      } else {
        state.handHolders.delete(authUser.id);
        if (state.handHolders.size < 2) {
          state.handHoldSince = null;
        }
      }

      io.to(roomId).emit('handhold:state', {
        holders: Array.from(state.handHolders),
        connectedSince: state.handHoldSince,
      });
    });

    // ============ DATE NIGHT, AMBIENCE & SHARED MUSIC ============
    socket.on('ambience:update', async (payload: { ambiencePreset: string }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      state.dateNight.ambiencePreset = payload.ambiencePreset;
      try {
        const prisma = getPrisma();
        await prisma.room.update({
          where: { id: roomId },
          data: { ambiencePreset: payload.ambiencePreset },
        });
      } catch {
        // Non-fatal
      }

      io.to(roomId).emit('ambience:updated', {
        ambiencePreset: payload.ambiencePreset,
        updatedBy: authUser.id,
      });
    });

    socket.on('datenight:timer', (payload: { action: 'start' | 'pause' | 'reset'; activeSessionId?: string | null }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      const now = Date.now();
      if (payload.action === 'start') {
        if (!state.dateNight.timerRunning) {
          state.dateNight.timerRunning = true;
          state.dateNight.timerStartedAt = now;
        }
        if (payload.activeSessionId !== undefined) {
          state.dateNight.activeSessionId = payload.activeSessionId;
        }
      } else if (payload.action === 'pause') {
        if (state.dateNight.timerRunning && state.dateNight.timerStartedAt) {
          state.dateNight.timerAccumulatedSeconds += Math.floor((now - state.dateNight.timerStartedAt) / 1000);
        }
        state.dateNight.timerRunning = false;
        state.dateNight.timerStartedAt = null;
      } else if (payload.action === 'reset') {
        state.dateNight.timerRunning = false;
        state.dateNight.timerStartedAt = null;
        state.dateNight.timerAccumulatedSeconds = 0;
        state.dateNight.activeSessionId = null;
      }

      io.to(roomId).emit('datenight:timer', {
        timerRunning: state.dateNight.timerRunning,
        timerStartedAt: state.dateNight.timerStartedAt,
        timerAccumulatedSeconds: state.dateNight.timerAccumulatedSeconds,
        activeSessionId: state.dateNight.activeSessionId,
      });
    });

    socket.on('datenight:game-update', (payload: {
      action: 'new-prompt' | 'submit-answer' | 'reveal';
      category?: string;
      promptId?: string;
      promptText?: string;
      subtype?: string | null;
      optionA?: string | null;
      optionB?: string | null;
      answer?: string;
    }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      if (payload.action === 'new-prompt') {
        state.dateNight.game = {
          category: payload.category || 'questions',
          promptId: payload.promptId || null,
          promptText: payload.promptText || null,
          subtype: payload.subtype || null,
          optionA: payload.optionA || null,
          optionB: payload.optionB || null,
          answers: {},
          revealed: false,
        };
      } else if (payload.action === 'submit-answer' && payload.answer !== undefined) {
        state.dateNight.game.answers[authUser.id] = String(payload.answer).slice(0, 500);
        const memberCount = state.onlineUsers.size;
        if (memberCount >= 2 && Object.keys(state.dateNight.game.answers).length >= 2) {
          state.dateNight.game.revealed = true;
        }
      } else if (payload.action === 'reveal') {
        state.dateNight.game.revealed = true;
      }

      io.to(roomId).emit('datenight:game-state', state.dateNight.game);
    });

    socket.on('music:sync', (payload: {
      sharedMode: boolean;
      trackId: string;
      isPlaying: boolean;
      currentTime: number;
      ambienceId: string | null;
    }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      state.music = {
        sharedMode: Boolean(payload.sharedMode),
        trackId: payload.trackId,
        isPlaying: Boolean(payload.isPlaying),
        currentTime: Number(payload.currentTime || 0),
        ambienceId: payload.ambienceId ?? null,
        serverTimestamp: Date.now(),
        updatedBy: authUser.id,
      };

      if (state.music.sharedMode) {
        socket.to(roomId).emit('music:sync', state.music);
      }
    });

    // ============ BOLLYWOOD MUSIC LOUNGE SYNC ============
    socket.on('music-lounge:load', (payload: {
      stationId?: string;
      track: BollywoodTrack;
      queue?: BollywoodTrack[];
      isPlaying?: boolean;
    }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      state.musicLounge = {
        stationId: payload.stationId || state.musicLounge.stationId,
        currentTrack: payload.track,
        queue: Array.isArray(payload.queue) ? payload.queue.slice(0, 40) : state.musicLounge.queue,
        isPlaying: payload.isPlaying ?? true,
        currentTime: 0,
        serverTimestamp: Date.now(),
        updatedBy: authUser.id,
      };
      io.to(roomId).emit('music-lounge:loaded', state.musicLounge);
    });

    socket.on('music-lounge:sync', (payload: {
      isPlaying: boolean;
      currentTime: number;
      action: 'play' | 'pause' | 'seek' | 'heartbeat';
    }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      state.musicLounge.isPlaying = Boolean(payload.isPlaying);
      state.musicLounge.currentTime = Number(payload.currentTime || 0);
      state.musicLounge.serverTimestamp = Date.now();
      state.musicLounge.updatedBy = authUser.id;
      socket.to(roomId).emit('music-lounge:sync', {
        ...state.musicLounge,
        action: payload.action,
      });
    });

    socket.on('music-lounge:queue-update', (payload: { queue: BollywoodTrack[] }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      const state = roomStates.get(roomId);
      if (!state) return;

      state.musicLounge.queue = Array.isArray(payload.queue) ? payload.queue.slice(0, 40) : [];
      io.to(roomId).emit('music-lounge:queue', { queue: state.musicLounge.queue });
    });

    socket.on('music-lounge:vibe', (payload: { emoji: string; label?: string }) => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;
      io.to(roomId).emit('music-lounge:vibe', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        emoji: String(payload.emoji || '🎵').slice(0, 8),
        label: payload.label ? String(payload.label).slice(0, 40) : undefined,
        fromName: authUser.displayName,
      });
    });

    // ============ KULFFI-STYLE MULTIPLAYER GAMES ============
    registerGameSocketHandlers(io, socket, authUser, () => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return null;
      const state = roomStates.get(roomId);
      if (!state) return null;
      const memberIds = Array.from(state.onlineUsers.keys());
      const memberNames: Record<string, string> = {};
      for (const [uid, info] of state.onlineUsers.entries()) {
        memberNames[uid] = info.displayName;
      }
      return { roomId, games: state.games, memberIds, memberNames };
    });

    socket.on('disconnect', async () => {
      const roomId = socket.data.activeRoomId as string | undefined;
      if (!roomId) return;

      const state = roomStates.get(roomId);
      if (state) {
        const entry = state.onlineUsers.get(authUser.id);
        if (entry) {
          entry.socketIds.delete(socket.id);
          if (entry.socketIds.size === 0) {
            entry.cameraOn = false;
            entry.micOn = false;
            state.handHolders.delete(authUser.id);
            state.handHoldSince = null;
          }
        }
        io.to(roomId).emit('room:presence', serializePresence(state));
        io.to(roomId).emit('handhold:state', {
          holders: Array.from(state.handHolders),
          connectedSince: state.handHoldSince,
        });
      }

      try {
        const prisma = getPrisma();
        await prisma.user.update({
          where: { id: authUser.id },
          data: { lastActiveAt: new Date() },
        });
      } catch {
        // Ignore
      }
    });
  });

  return io;
}
