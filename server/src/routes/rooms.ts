import { Router } from 'express';
import { getPrisma } from '../db/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { deleteUploadedFileByUrl } from '../middleware/upload.js';
import { generateInviteCode } from '../utils/inviteCode.js';

const router = Router();

const MEMBER_SELECT = {
  id: true,
  email: true,
  displayName: true,
  avatarUrl: true,
  bio: true,
  locationLabel: true,
  timezone: true,
  statusMessage: true,
  lastActiveAt: true,
  roomId: true,
};

router.get('/current', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const prisma = getPrisma();
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { roomId: true },
    });

    if (!user?.roomId) {
      res.json({ room: null });
      return;
    }

    const room = await prisma.room.findUnique({
      where: { id: user.roomId },
      include: { members: { select: MEMBER_SELECT } },
    });

    res.json({ room });
  } catch (err) {
    console.error('[Room Current]', err);
    res.status(500).json({ error: 'Unable to fetch room details' });
  }
});

router.post('/create', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const prisma = getPrisma();
    const userId = req.user!.id;
    const name = String(req.body?.name || 'Our Private Space').trim() || 'Our Private Space';
    const coupleNickname = req.body?.coupleNickname ? String(req.body.coupleNickname).trim() : null;
    const relationshipStartDate = req.body?.relationshipStartDate ? new Date(req.body.relationshipStartDate) : null;
    const anniversaryDate = req.body?.anniversaryDate ? new Date(req.body.anniversaryDate) : null;

    const currentUser = await prisma.user.findUnique({
      where: { id: userId },
      select: { roomId: true },
    });

    if (currentUser?.roomId) {
      res.status(409).json({ error: 'You are already in a private room. Leave your current room first.' });
      return;
    }

    let inviteCode = generateInviteCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const exists = await prisma.room.findUnique({ where: { inviteCode } });
      if (!exists) break;
      inviteCode = generateInviteCode();
    }

    const room = await prisma.$transaction(async (tx) => {
      const created = await tx.room.create({
        data: {
          name,
          inviteCode,
          coupleNickname,
          relationshipStartDate: relationshipStartDate && !Number.isNaN(relationshipStartDate.getTime()) ? relationshipStartDate : null,
          anniversaryDate: anniversaryDate && !Number.isNaN(anniversaryDate.getTime()) ? anniversaryDate : null,
          createdById: userId,
        },
      });

      await tx.user.update({
        where: { id: userId },
        data: { roomId: created.id },
      });

      return tx.room.findUnique({
        where: { id: created.id },
        include: { members: { select: MEMBER_SELECT } },
      });
    });

    res.status(201).json({ room });
  } catch (err) {
    console.error('[Room Create]', err);
    res.status(500).json({ error: 'Failed to create private room' });
  }
});

router.post('/join', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const rawCode = String(req.body?.inviteCode || '').trim().toUpperCase();
    if (!rawCode) {
      res.status(400).json({ error: 'Invitation code is required' });
      return;
    }

    const prisma = getPrisma();
    const userId = req.user!.id;

    const result = await prisma.$transaction(async (tx) => {
      const room = await tx.room.findUnique({
        where: { inviteCode: rawCode },
        include: { members: { select: { id: true } } },
      });

      if (!room) {
        return { status: 404 as const, error: 'No private room found with that invitation code' };
      }

      const alreadyMember = room.members.some((m) => m.id === userId);
      if (alreadyMember) {
        const full = await tx.room.findUnique({
          where: { id: room.id },
          include: { members: { select: MEMBER_SELECT } },
        });
        return { status: 200 as const, room: full };
      }

      const currentUser = await tx.user.findUnique({
        where: { id: userId },
        select: { roomId: true },
      });
      if (currentUser?.roomId && currentUser.roomId !== room.id) {
        return {
          status: 409 as const,
          error: 'You already belong to another private room. Leave it before joining a new one.',
        };
      }

      // Strict 2-partner limit per room
      if (room.members.length >= 2) {
        return {
          status: 403 as const,
          error: 'This private room is full. Only two authorized partners are allowed per room.',
        };
      }

      await tx.user.update({
        where: { id: userId },
        data: { roomId: room.id, lastActiveAt: new Date() },
      });

      const updatedRoom = await tx.room.findUnique({
        where: { id: room.id },
        include: { members: { select: MEMBER_SELECT } },
      });
      return { status: 200 as const, room: updatedRoom };
    }, { isolationLevel: 'Serializable' });

    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    res.json({ room: result.room });
  } catch (err) {
    console.error('[Room Join]', err);
    res.status(500).json({ error: 'Failed to join private room' });
  }
});

router.put('/couple-profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const prisma = getPrisma();
    const userId = req.user!.id;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { roomId: true } });

    if (!user?.roomId) {
      res.status(403).json({ error: 'Join or create a private room first' });
      return;
    }

    const name = req.body?.name ? String(req.body.name).trim() : undefined;
    const coupleNickname = req.body?.coupleNickname !== undefined ? String(req.body.coupleNickname).trim() : undefined;
    const storyNote = req.body?.storyNote !== undefined ? String(req.body.storyNote).trim() : undefined;
    const ambiencePreset = req.body?.ambiencePreset ? String(req.body.ambiencePreset).trim() : undefined;

    const parseOptionalDate = (val: unknown): Date | null | undefined => {
      if (val === undefined) return undefined;
      if (val === null || val === '') return null;
      const d = new Date(String(val));
      return Number.isNaN(d.getTime()) ? undefined : d;
    };

    const relationshipStartDate = parseOptionalDate(req.body?.relationshipStartDate);
    const anniversaryDate = parseOptionalDate(req.body?.anniversaryDate);

    const room = await prisma.room.update({
      where: { id: user.roomId },
      data: {
        ...(name !== undefined ? { name } : {}),
        ...(coupleNickname !== undefined ? { coupleNickname: coupleNickname || null } : {}),
        ...(storyNote !== undefined ? { storyNote: storyNote || null } : {}),
        ...(ambiencePreset !== undefined ? { ambiencePreset } : {}),
        ...(relationshipStartDate !== undefined ? { relationshipStartDate } : {}),
        ...(anniversaryDate !== undefined ? { anniversaryDate } : {}),
      },
      include: { members: { select: MEMBER_SELECT } },
    });

    res.json({ room });
  } catch (err) {
    console.error('[Couple Profile Update]', err);
    res.status(500).json({ error: 'Failed to update couple profile' });
  }
});

router.post('/regenerate-code', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const prisma = getPrisma();
    const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { roomId: true } });
    if (!user?.roomId) {
      res.status(403).json({ error: 'No active private room' });
      return;
    }

    const inviteCode = generateInviteCode();
    const room = await prisma.room.update({
      where: { id: user.roomId },
      data: { inviteCode },
      include: { members: { select: MEMBER_SELECT } },
    });

    res.json({ room });
  } catch (err) {
    console.error('[Regenerate Code]', err);
    res.status(500).json({ error: 'Unable to regenerate invite code' });
  }
});

router.post('/leave', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const prisma = getPrisma();
    const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { roomId: true } });
    if (!user?.roomId) {
      res.json({ ok: true });
      return;
    }

    const roomId = user.roomId;
    const filesToDelete = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: req.user!.id },
        data: { roomId: null },
      });

      const remaining = await tx.user.count({ where: { roomId } });
      if (remaining === 0) {
        const [memories, messages] = await Promise.all([
          tx.memory.findMany({ where: { roomId }, select: { imageUrl: true } }),
          tx.message.findMany({ where: { roomId, mediaUrl: { not: null } }, select: { mediaUrl: true } }),
        ]);
        await tx.room.delete({ where: { id: roomId } });
        return [
          ...memories.map((m) => m.imageUrl),
          ...messages.map((m) => m.mediaUrl),
        ];
      }
      return [] as Array<string | null>;
    });

    filesToDelete.forEach((url) => deleteUploadedFileByUrl(url));
    res.json({ ok: true });
  } catch (err) {
    console.error('[Leave Room]', err);
    res.status(500).json({ error: 'Failed to leave private room' });
  }
});

export default router;
