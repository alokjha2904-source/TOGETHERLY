import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { getPrisma } from '../db/prisma.js';
import {
  requireAuth,
  sanitizeUser,
  signAuthToken,
  type AuthenticatedRequest,
} from '../middleware/auth.js';
import { deleteUploadedFileByUrl, imageUpload } from '../middleware/upload.js';

const router = Router();

const USER_PUBLIC_SELECT = {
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
  createdAt: true,
};

router.post('/register', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const displayName = String(req.body?.displayName || '').trim();
    const locationLabel = req.body?.locationLabel ? String(req.body.locationLabel).trim() : null;
    const timezone = req.body?.timezone ? String(req.body.timezone).trim() : 'UTC';

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please provide a valid email address' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }
    if (displayName.length < 2) {
      res.status(400).json({ error: 'Display name must be at least 2 characters' });
      return;
    }

    const prisma = getPrisma();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        displayName,
        locationLabel,
        timezone,
      },
    });

    const token = signAuthToken({ userId: user.id, email: user.email });
    res.status(201).json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    console.error('[Auth Register]', err);
    res.status(500).json({ error: 'Unable to create account right now' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const prisma = getPrisma();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { lastActiveAt: new Date() },
    });

    const token = signAuthToken({ userId: updated.id, email: updated.email });
    res.json({
      token,
      user: sanitizeUser(updated),
    });
  } catch (err) {
    console.error('[Auth Login]', err);
    res.status(500).json({ error: 'Unable to sign in right now' });
  }
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const prisma = getPrisma();
    const user = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: USER_PUBLIC_SELECT,
    });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    let room = null;
    if (user.roomId) {
      room = await prisma.room.findUnique({
        where: { id: user.roomId },
        include: {
          members: { select: USER_PUBLIC_SELECT },
        },
      });
    }

    res.json({ user, room });
  } catch (err) {
    console.error('[Auth Me]', err);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

router.put('/profile', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const displayName = req.body?.displayName ? String(req.body.displayName).trim() : undefined;
    const bio = req.body?.bio !== undefined ? String(req.body.bio).trim() : undefined;
    const locationLabel = req.body?.locationLabel !== undefined ? String(req.body.locationLabel).trim() : undefined;
    const timezone = req.body?.timezone !== undefined ? String(req.body.timezone).trim() : undefined;
    const statusMessage = req.body?.statusMessage !== undefined ? String(req.body.statusMessage).trim() : undefined;
    const avatarUrl = req.body?.avatarUrl !== undefined ? String(req.body.avatarUrl).trim() : undefined;

    if (displayName !== undefined && displayName.length < 2) {
      res.status(400).json({ error: 'Display name must be at least 2 characters' });
      return;
    }

    const prisma = getPrisma();
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: {
        ...(displayName !== undefined ? { displayName } : {}),
        ...(bio !== undefined ? { bio } : {}),
        ...(locationLabel !== undefined ? { locationLabel } : {}),
        ...(timezone !== undefined ? { timezone } : {}),
        ...(statusMessage !== undefined ? { statusMessage } : {}),
        ...(avatarUrl !== undefined ? { avatarUrl: avatarUrl || null } : {}),
        lastActiveAt: new Date(),
      },
      select: USER_PUBLIC_SELECT,
    });

    res.json({ user });
  } catch (err) {
    console.error('[Profile Update]', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

router.post('/avatar', requireAuth, imageUpload.single('file'), async (req: AuthenticatedRequest, res) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No image file provided' });
      return;
    }

    const avatarUrl = `/api/uploads/images/${req.file.filename}`;
    const prisma = getPrisma();
    const existing = await prisma.user.findUnique({
      where: { id: req.user!.id },
      select: { avatarUrl: true },
    });
    const user = await prisma.user.update({
      where: { id: req.user!.id },
      data: { avatarUrl },
      select: USER_PUBLIC_SELECT,
    });

    if (existing?.avatarUrl && existing.avatarUrl !== avatarUrl) {
      deleteUploadedFileByUrl(existing.avatarUrl);
    }

    res.json({ user, avatarUrl });
  } catch (err) {
    console.error('[Avatar Upload]', err);
    res.status(500).json({ error: 'Failed to upload avatar' });
  }
});

export default router;
