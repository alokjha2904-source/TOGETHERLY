import { Router } from 'express';
import { getPrisma } from '../db/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

function computeNextAnniversary(baseDate: Date | null): Date | null {
  if (!baseDate) return null;
  const now = new Date();
  const next = new Date(baseDate);
  next.setFullYear(now.getFullYear());
  if (next.getTime() <= now.getTime()) {
    next.setFullYear(now.getFullYear() + 1);
  }
  return next;
}

router.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.json({ hasRoom: false });
      return;
    }

    const prisma = getPrisma();
    const room = await prisma.room.findUnique({
      where: { id: req.user.roomId },
      include: {
        members: {
          select: {
            id: true,
            displayName: true,
            avatarUrl: true,
            locationLabel: true,
            timezone: true,
            statusMessage: true,
            lastActiveAt: true,
          },
        },
        memories: {
          orderBy: { specialDate: 'desc' },
          take: 6,
        },
        dateNightLogs: {
          orderBy: { startedAt: 'desc' },
          take: 5,
        },
        watchSessions: {
          orderBy: { startedAt: 'desc' },
          take: 5,
        },
        _count: {
          select: {
            memories: true,
            messages: true,
            dateNightLogs: true,
            watchSessions: true,
          },
        },
      },
    });

    if (!room) {
      res.json({ hasRoom: false });
      return;
    }

    const now = Date.now();
    const startRef = room.relationshipStartDate || room.createdAt;
    const daysTogether = Math.max(1, Math.floor((now - startRef.getTime()) / (1000 * 60 * 60 * 24)) + 1);
    const annivBase = room.anniversaryDate || room.relationshipStartDate || room.createdAt;
    const nextAnniversary = computeNextAnniversary(annivBase);
    const partner = room.members.find((m) => m.id !== req.user!.id) || null;

    res.json({
      hasRoom: true,
      stats: {
        daysTogether,
        nextAnniversaryAt: nextAnniversary?.toISOString() || null,
        totalWatchSeconds: room.totalWatchSeconds,
        totalMoviesWatched: room.totalMoviesWatched,
        totalVirtualDates: room.totalVirtualDates,
        totalHeartsSent: room.totalHeartsSent,
        sharedMemoriesCount: room._count.memories,
        messagesCount: room._count.messages,
        partnerLastActiveAt: partner?.lastActiveAt?.toISOString() || null,
      },
      room: {
        id: room.id,
        name: room.name,
        inviteCode: room.inviteCode,
        coupleNickname: room.coupleNickname,
        relationshipStartDate: room.relationshipStartDate,
        anniversaryDate: room.anniversaryDate,
        storyNote: room.storyNote,
        ambiencePreset: room.ambiencePreset,
        members: room.members,
      },
      recentMemories: room.memories,
      recentDates: room.dateNightLogs,
      recentWatchSessions: room.watchSessions,
    });
  } catch (err) {
    console.error('[Dashboard]', err);
    res.status(500).json({ error: 'Failed to load love dashboard' });
  }
});

router.post('/watch-log', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Join a private room first' });
      return;
    }

    const mode = req.body?.mode === 'youtube' ? 'youtube' : 'local';
    const title = String(req.body?.title || 'Watch Together Session').slice(0, 140);
    const addedSeconds = Math.max(0, Math.min(Number(req.body?.seconds || 0), 300));
    const isNewMovie = Boolean(req.body?.isNewMovie);

    const prisma = getPrisma();
    const room = await prisma.$transaction(async (tx) => {
      if (isNewMovie) {
        await tx.watchSession.create({
          data: {
            roomId: req.user!.roomId!,
            mode,
            title,
            durationWatchedSeconds: Math.round(addedSeconds),
          },
        });
      }
      return tx.room.update({
        where: { id: req.user!.roomId! },
        data: {
          totalWatchSeconds: { increment: Math.round(addedSeconds) },
          ...(isNewMovie ? { totalMoviesWatched: { increment: 1 } } : {}),
        },
        select: {
          totalWatchSeconds: true,
          totalMoviesWatched: true,
        },
      });
    });

    res.json(room);
  } catch (err) {
    console.error('[Watch Log]', err);
    res.status(500).json({ error: 'Unable to log watch progress' });
  }
});

export default router;
