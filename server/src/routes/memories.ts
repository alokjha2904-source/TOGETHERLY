import { Router } from 'express';
import { getPrisma } from '../db/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { deleteUploadedFileByUrl, imageUpload } from '../middleware/upload.js';

const router = Router();

router.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Join a private room to view shared memories' });
      return;
    }

    const prisma = getPrisma();
    const memories = await prisma.memory.findMany({
      where: { roomId: req.user.roomId },
      orderBy: [{ specialDate: 'desc' }, { createdAt: 'desc' }],
      include: {
        uploadedBy: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
      },
    });

    res.json({ memories });
  } catch (err) {
    console.error('[Memories List]', err);
    res.status(500).json({ error: 'Failed to load memories' });
  }
});

router.post('/', requireAuth, imageUpload.single('photo'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Join a private room to save memories' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Please select a photo for this memory' });
      return;
    }

    const title = String(req.body?.title || 'Special Moment').trim() || 'Special Moment';
    const caption = req.body?.caption ? String(req.body.caption).trim() : null;
    const location = req.body?.location ? String(req.body.location).trim() : null;
    const isMilestone = req.body?.isMilestone === 'true' || req.body?.isMilestone === true;
    const parsedDate = req.body?.specialDate ? new Date(String(req.body.specialDate)) : new Date();
    const specialDate = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

    const imageUrl = `/api/uploads/images/${req.file.filename}`;
    const prisma = getPrisma();

    const memory = await prisma.memory.create({
      data: {
        roomId: req.user.roomId,
        uploadedById: req.user.id,
        title,
        caption,
        location,
        isMilestone,
        specialDate,
        imageUrl,
      },
      include: {
        uploadedBy: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
      },
    });

    res.status(201).json({ memory });
  } catch (err) {
    console.error('[Memories Create]', err);
    res.status(500).json({ error: 'Failed to save memory' });
  }
});

router.patch('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }
    const prisma = getPrisma();
    const existing = await prisma.memory.findUnique({ where: { id: req.params.id } });
    if (!existing || existing.roomId !== req.user.roomId) {
      res.status(404).json({ error: 'Memory not found in your room' });
      return;
    }

    const updated = await prisma.memory.update({
      where: { id: existing.id },
      data: {
        ...(req.body?.title !== undefined ? { title: String(req.body.title).trim() } : {}),
        ...(req.body?.caption !== undefined ? { caption: String(req.body.caption).trim() || null } : {}),
        ...(req.body?.isMilestone !== undefined ? { isMilestone: Boolean(req.body.isMilestone) } : {}),
      },
      include: {
        uploadedBy: {
          select: { id: true, displayName: true, avatarUrl: true },
        },
      },
    });

    res.json({ memory: updated });
  } catch (err) {
    console.error('[Memories Update]', err);
    res.status(500).json({ error: 'Failed to update memory' });
  }
});

router.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.user?.roomId) {
      res.status(403).json({ error: 'Unauthorized' });
      return;
    }
    const prisma = getPrisma();
    const existing = await prisma.memory.findUnique({ where: { id: req.params.id } });
    if (!existing || existing.roomId !== req.user.roomId) {
      res.status(404).json({ error: 'Memory not found in your room' });
      return;
    }

    await prisma.memory.delete({ where: { id: existing.id } });
    deleteUploadedFileByUrl(existing.imageUrl);
    res.json({ ok: true });
  } catch (err) {
    console.error('[Memories Delete]', err);
    res.status(500).json({ error: 'Failed to delete memory' });
  }
});

export default router;
