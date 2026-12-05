import { Router } from 'express';
import type { Server } from 'socket.io';
import { getPrisma } from '../db/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { imageUpload } from '../middleware/upload.js';

const router = Router();

let ioRef: Server | null = null;
export function attachStreaksSocket(io: Server) {
  ioRef = io;
}

const DAILY_QUESTIONS = [
  'What small thing made you smile and think of me today?',
  'If we had an unplanned 2-hour date tonight, what would we do?',
  'Which memory of us makes your chest feel warmest right now?',
  'What is one song lyric that describes how you feel about us today?',
  'When we reunite next, what is the first food we are ordering together?',
  'What is something you admire about how your partner handled this week?',
  'Rate today from 1–10 and tell your partner one thing that would make tomorrow a 10.',
  'Describe your partner in three words without using "love" or "cute".',
];

const MILESTONES: Array<{ days: number; key: string; title: string }> = [
  { days: 3, key: 'spark-3', title: '3-Day Blush Spark' },
  { days: 7, key: 'flame-7', title: '7-Day Warm Flame' },
  { days: 14, key: 'rosegold-14', title: '14-Day Rose Gold Fire' },
  { days: 30, key: 'aurora-30', title: '30-Day Eternal Aurora' },
  { days: 100, key: 'centennial-100', title: '100-Day Soulbound' },
];

export function getDateKey(offsetDays = 0): string {
  const d = new Date(Date.now() + offsetDays * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export function getDailyQuestionForDate(dateKey: string): string {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  return DAILY_QUESTIONS[hash % DAILY_QUESTIONS.length];
}

export function computeFlameStage(days: number): string {
  if (days >= 30) return 'eternal-aurora';
  if (days >= 14) return 'rose-gold';
  if (days >= 3) return 'warm-flame';
  return 'spark';
}

function daysBetweenDateKeys(a: string, b: string): number {
  const tA = new Date(`${a}T00:00:00.000Z`).getTime();
  const tB = new Date(`${b}T00:00:00.000Z`).getTime();
  return Math.round((tB - tA) / 86_400_000);
}

async function buildStreakPayload(roomId: string) {
  const prisma = getPrisma();
  const today = getDateKey(0);
  const yesterday = getDateKey(-1);

  let streak = await prisma.streak.findUnique({ where: { roomId } });
  if (!streak) {
    streak = await prisma.streak.create({
      data: { roomId, freezeShields: 1 },
    });
  }

  // Evaluate missed days and auto-consume 1 Freeze Shield if exactly 1 day gap occurred (gap === 2 from today)
  if (streak.lastIgnitedDate && streak.currentStreak > 0) {
    const gapFromToday = daysBetweenDateKeys(streak.lastIgnitedDate, today);
    if (gapFromToday === 2 && streak.lastFrozenDate !== yesterday) {
      if (streak.freezeShields > 0) {
        streak = await prisma.streak.update({
          where: { id: streak.id },
          data: {
            freezeShields: { decrement: 1 },
            lastFrozenDate: yesterday,
          },
        });
      } else {
        streak = await prisma.streak.update({
          where: { id: streak.id },
          data: {
            currentStreak: 0,
            flameStage: 'spark',
          },
        });
      }
    } else if (gapFromToday > 2 && streak.lastFrozenDate !== yesterday) {
      streak = await prisma.streak.update({
        where: { id: streak.id },
        data: {
          currentStreak: 0,
          flameStage: 'spark',
        },
      });
    }
  }

  const [todayCheckIns, recentCheckIns, milestones, members] = await Promise.all([
    prisma.dailyCheckIn.findMany({
      where: { roomId, dateKey: today },
      include: { user: { select: { id: true, displayName: true, avatarUrl: true } } },
    }),
    prisma.dailyCheckIn.findMany({
      where: { roomId },
      orderBy: { createdAt: 'desc' },
      take: 14,
      include: { user: { select: { id: true, displayName: true, avatarUrl: true } } },
    }),
    prisma.streakMilestone.findMany({
      where: { roomId },
      orderBy: { milestoneDays: 'asc' },
    }),
    prisma.user.findMany({
      where: { roomId },
      select: { id: true, displayName: true, avatarUrl: true },
    }),
  ]);

  return {
    streak,
    todayKey: today,
    dailyQuestion: getDailyQuestionForDate(today),
    todayCheckIns,
    recentCheckIns,
    milestones,
    availableMilestones: MILESTONES,
    roomMemberCount: members.length,
    ignitedToday: streak.lastIgnitedDate === today,
  };
}

router.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Join a private room to access couple streaks' });
      return;
    }
    const payload = await buildStreakPayload(req.user.roomId);
    res.json(payload);
  } catch (err) {
    console.error('[Streak Get]', err);
    res.status(500).json({ error: 'Failed to load couple streak' });
  }
});

router.post('/check-in', requireAuth, imageUpload.single('photo'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Join a private room first' });
      return;
    }

    const roomId = req.user.roomId;
    const userId = req.user.id;
    const today = getDateKey(0);
    const ritualType = ['question', 'pulse', 'mood-snap'].includes(String(req.body?.ritualType))
      ? String(req.body.ritualType)
      : 'pulse';
    const answerText = req.body?.answerText ? String(req.body.answerText).trim().slice(0, 600) : null;
    const moodEmoji = req.body?.moodEmoji ? String(req.body.moodEmoji).trim().slice(0, 16) : null;
    const photoUrl = req.file ? `/api/uploads/images/${req.file.filename}` : null;

    const prisma = getPrisma();

    await prisma.dailyCheckIn.upsert({
      where: {
        roomId_userId_dateKey: { roomId, userId, dateKey: today },
      },
      update: {
        ritualType,
        ...(answerText !== null ? { answerText } : {}),
        ...(moodEmoji !== null ? { moodEmoji } : {}),
        ...(photoUrl !== null ? { photoUrl } : {}),
      },
      create: {
        roomId,
        userId,
        dateKey: today,
        ritualType,
        answerText,
        moodEmoji,
        photoUrl,
      },
    });

    const [membersCount, todayCount] = await Promise.all([
      prisma.user.count({ where: { roomId } }),
      prisma.dailyCheckIn.count({ where: { roomId, dateKey: today } }),
    ]);

    // Ignite the daily flame when both partners in the room complete today's ritual
    const requiredPartners = Math.max(2, membersCount);
    let streak = await prisma.streak.findUnique({ where: { roomId } });
    if (!streak) {
      streak = await prisma.streak.create({ data: { roomId, freezeShields: 1 } });
    }

    if (todayCount >= requiredPartners && streak.lastIgnitedDate !== today) {
      const yesterday = getDateKey(-1);
      const continued =
        streak.lastIgnitedDate === yesterday || streak.lastFrozenDate === yesterday;
      const nextStreak = continued ? streak.currentStreak + 1 : 1;
      const nextLongest = Math.max(streak.longestStreak, nextStreak);
      const nextStage = computeFlameStage(nextStreak);
      const earnedShield = nextStreak > 0 && nextStreak % 7 === 0 && streak.freezeShields < 3 ? 1 : 0;

      const unlockedIds: string[] = Array.isArray(streak.unlockedBadges)
        ? (streak.unlockedBadges as string[])
        : [];
      for (const m of MILESTONES) {
        if (nextStreak >= m.days) {
          if (!unlockedIds.includes(m.key)) unlockedIds.push(m.key);
          await prisma.streakMilestone.upsert({
            where: { roomId_milestoneDays: { roomId, milestoneDays: m.days } },
            update: {},
            create: {
              roomId,
              milestoneDays: m.days,
              badgeKey: m.key,
              badgeTitle: m.title,
            },
          });
        }
      }

      await prisma.streak.update({
        where: { id: streak.id },
        data: {
          currentStreak: nextStreak,
          longestStreak: nextLongest,
          lastIgnitedDate: today,
          flameStage: nextStage,
          freezeShields: { increment: earnedShield },
          unlockedBadges: unlockedIds as unknown as object,
        },
      });
    }

    const updatedPayload = await buildStreakPayload(roomId);
    ioRef?.to(roomId).emit('streak:updated', updatedPayload);
    res.json(updatedPayload);
  } catch (err) {
    console.error('[Streak Check-In]', err);
    res.status(500).json({ error: 'Failed to record daily ritual' });
  }
});

router.post('/nudge', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Join a private room first' });
      return;
    }

    const roomId = req.user.roomId;
    const prisma = getPrisma();
    await prisma.streak.upsert({
      where: { roomId },
      update: { lastNudgeAt: new Date() },
      create: { roomId, lastNudgeAt: new Date() },
    });

    ioRef?.to(roomId).emit('streak:nudge', {
      fromUserId: req.user.id,
      fromName: req.user.displayName,
      message: `${req.user.displayName} nudged you to keep your Love Flame alive today! 🔥`,
      sentAt: Date.now(),
    });

    res.json({ ok: true });
  } catch (err) {
    console.error('[Streak Nudge]', err);
    res.status(500).json({ error: 'Failed to send streak nudge' });
  }
});

router.put('/theme-badge', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Join a private room first' });
      return;
    }

    const badgeKey = req.body?.badgeKey ? String(req.body.badgeKey).trim() : null;
    const prisma = getPrisma();
    const updated = await prisma.streak.upsert({
      where: { roomId: req.user.roomId },
      update: { activeThemeBadge: badgeKey },
      create: { roomId: req.user.roomId, activeThemeBadge: badgeKey },
    });

    res.json({ streak: updated });
  } catch (err) {
    console.error('[Streak Badge Update]', err);
    res.status(500).json({ error: 'Failed to activate theme badge' });
  }
});

export default router;
