import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { getPrisma } from '../db/prisma.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { UPLOADS_ROOT } from '../middleware/upload.js';

const router = Router();
const ALLOWED_FOLDERS = new Set(['images', 'chat']);

router.get('/:folder/:filename', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const folder = req.params.folder;
    const safeFilename = path.basename(req.params.filename);

    if (!ALLOWED_FOLDERS.has(folder) || safeFilename !== req.params.filename) {
      res.status(400).json({ error: 'Invalid media path' });
      return;
    }

    const fullPath = path.join(UPLOADS_ROOT, folder, safeFilename);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    const mediaUrl = `/api/uploads/${folder}/${safeFilename}`;
    const prisma = getPrisma();
    const userId = req.user!.id;
    const roomId = req.user!.roomId;

    let authorized = false;
    if (folder === 'images') {
      const avatarOwner = await prisma.user.findFirst({
        where: {
          avatarUrl: mediaUrl,
          OR: [
            { id: userId },
            ...(roomId ? [{ roomId }] : []),
          ],
        },
        select: { id: true },
      });
      if (avatarOwner) {
        authorized = true;
      } else if (roomId) {
        const [memory, checkIn] = await Promise.all([
          prisma.memory.findFirst({
            where: { roomId, imageUrl: mediaUrl },
            select: { id: true },
          }),
          prisma.dailyCheckIn.findFirst({
            where: { roomId, photoUrl: mediaUrl },
            select: { id: true },
          }),
        ]);
        if (memory || checkIn) authorized = true;
      }
    } else if (folder === 'chat' && roomId) {
      const msg = await prisma.message.findFirst({
        where: { roomId, mediaUrl },
        select: { id: true },
      });
      if (msg) authorized = true;
    }

    if (!authorized) {
      res.status(403).json({ error: 'You do not have permission to view this private file' });
      return;
    }

    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(fullPath);
  } catch (err) {
    console.error('[Protected Upload Serve]', err);
    res.status(500).json({ error: 'Failed to serve file' });
  }
});

export default router;
