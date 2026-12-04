import { Router } from 'express';
import { getPrisma } from '../db/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { COUPLE_PROMPTS } from '../utils/prompts.js';

const router = Router();

router.get('/prompts', requireAuth, (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const filtered = category
    ? COUPLE_PROMPTS.filter((p) => p.category === category)
    : COUPLE_PROMPTS;
  res.json({ prompts: filtered });
});

router.get('/sessions', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Join a private room first' });
      return;
    }

    const prisma = getPrisma();
    const sessions = await prisma.dateNightSession.findMany({
      where: { roomId: req.user.roomId },
      orderBy: { startedAt: 'desc' },
      take: 20,
      include: {
        startedBy: { select: { id: true, displayName: true } },
      },
    });
    res.json({ sessions });
  } catch (err) {
    console.error('[DateNight Sessions]', err);
    res.status(500).json({ error: 'Failed to load date night history' });
  }
});

router.post('/sessions/start', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Join a private room first' });
      return;
    }

    const theme = String(req.body?.theme || 'pink-sunset');
    const activityType = req.body?.activityType ? String(req.body.activityType) : null;
    const prisma = getPrisma();

    const session = await prisma.$transaction(async (tx) => {
      const created = await tx.dateNightSession.create({
        data: {
          roomId: req.user!.roomId!,
          startedById: req.user!.id,
          theme,
          activityType,
        },
        include: {
          startedBy: { select: { id: true, displayName: true } },
        },
      });
      await tx.room.update({
        where: { id: req.user!.roomId! },
        data: {
          totalVirtualDates: { increment: 1 },
          ambiencePreset: theme,
        },
      });
      return created;
    });

    res.status(201).json({ session });
  } catch (err) {
    console.error('[DateNight Start]', err);
    res.status(500).json({ error: 'Failed to start date night session' });
  }
});

router.post('/sessions/:id/end', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }

    const prisma = getPrisma();
    const existing = await prisma.dateNightSession.findUnique({ where: { id: req.params.id } });
    if (!existing || existing.roomId !== req.user.roomId) {
      res.status(404).json({ error: 'Date night session not found' });
      return;
    }

    const now = new Date();
    const durationSeconds = Math.max(
      Number(req.body?.durationSeconds || 0),
      Math.floor((now.getTime() - existing.startedAt.getTime()) / 1000),
    );
    const notes = req.body?.notes ? String(req.body.notes).trim() : existing.notes;

    const updated = await prisma.dateNightSession.update({
      where: { id: existing.id },
      data: {
        endedAt: now,
        durationSeconds,
        notes,
      },
    });

    res.json({ session: updated });
  } catch (err) {
    console.error('[DateNight End]', err);
    res.status(500).json({ error: 'Failed to complete date night session' });
  }
});

export default router;
