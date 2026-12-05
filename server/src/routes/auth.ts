import crypto from 'node:crypto';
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
import { isSmtpConfigured, sendPasswordResetOtpEmail } from '../utils/mailer.js';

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
    const suppliedPin = String(req.body?.recoveryPin || '').trim();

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
    if (suppliedPin && !/^\d{6}$/.test(suppliedPin)) {
      res.status(400).json({ error: 'Recovery backup PIN must be exactly 6 digits' });
      return;
    }

    const prisma = getPrisma();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    const recoveryPin = suppliedPin || String(crypto.randomInt(100000, 999999));
    const [passwordHash, recoveryPinHash] = await Promise.all([
      bcrypt.hash(password, 10),
      bcrypt.hash(recoveryPin, 10),
    ]);

    const user = await prisma.user.create({
      data: {
        email,
        passwordHash,
        recoveryPinHash,
        displayName,
        locationLabel,
        timezone,
      },
    });

    const token = signAuthToken({ userId: user.id, email: user.email });
    const {
      recoveryPinHash: _rp,
      passwordResetCodeHash: _prc,
      passwordResetExpiresAt: _pre,
      passwordResetAttempts: _pra,
      ...safeUser
    } = sanitizeUser(user);

    res.status(201).json({
      token,
      user: safeUser,
      backupRecoveryPin: suppliedPin ? undefined : recoveryPin,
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
    const {
      recoveryPinHash: _rp,
      passwordResetCodeHash: _prc,
      passwordResetExpiresAt: _pre,
      passwordResetAttempts: _pra,
      ...safeUser
    } = sanitizeUser(updated);

    res.json({
      token,
      user: safeUser,
    });
  } catch (err) {
    console.error('[Auth Login]', err);
    res.status(500).json({ error: 'Unable to sign in right now' });
  }
});

router.post('/forgot-password', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address' });
      return;
    }

    const prisma = getPrisma();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      // Do not reveal account existence while informing recovery methods
      res.json({
        ok: true,
        delivery: isSmtpConfigured() ? 'email' : 'backup-pin-or-log',
        message: isSmtpConfigured()
          ? 'If that email exists, a 6-digit verification code has been sent.'
          : 'If that email exists, enter your 6-digit Backup Recovery PIN (or OTP from server logs) to reset your password.',
      });
      return;
    }

    const otp = String(crypto.randomInt(100000, 999999));
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetCodeHash: otpHash,
        passwordResetExpiresAt: expiresAt,
        passwordResetAttempts: 0,
      },
    });

    let sentEmail = false;
    if (isSmtpConfigured()) {
      try {
        sentEmail = await sendPasswordResetOtpEmail(user.email, user.displayName, otp);
      } catch (mailErr) {
        console.error('[Auth SMTP Send Error]', mailErr);
      }
    }

    if (!sentEmail) {
      console.log(`[Auth OTP] 6-digit password reset code for ${user.email}: ${otp} (valid 15m)`);
    }

    res.json({
      ok: true,
      delivery: sentEmail ? 'email' : 'backup-pin-or-log',
      hasBackupPin: Boolean(user.recoveryPinHash),
      message: sentEmail
        ? 'A 6-digit verification code has been sent to your email.'
        : 'SMTP is not configured on this server. Enter the 6-digit Backup PIN you saved at signup (or the 6-digit OTP from server logs).',
    });
  } catch (err) {
    console.error('[Forgot Password]', err);
    res.status(500).json({ error: 'Unable to process password recovery request' });
  }
});

router.post('/reset-password', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!email || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Valid email and 6-digit verification code / Backup PIN are required' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters' });
      return;
    }

    const prisma = getPrisma();
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      res.status(400).json({ error: 'Invalid verification code or email' });
      return;
    }

    if (user.passwordResetAttempts >= 5) {
      res.status(429).json({ error: 'Too many invalid attempts. Please request a fresh reset code.' });
      return;
    }

    let matched = false;
    if (
      user.passwordResetCodeHash &&
      user.passwordResetExpiresAt &&
      user.passwordResetExpiresAt.getTime() > Date.now()
    ) {
      matched = await bcrypt.compare(code, user.passwordResetCodeHash);
    }

    if (!matched && user.recoveryPinHash) {
      matched = await bcrypt.compare(code, user.recoveryPinHash);
    }

    if (!matched) {
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordResetAttempts: { increment: 1 } },
      });
      res.status(400).json({ error: 'Invalid or expired 6-digit code / Backup PIN' });
      return;
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: newHash,
        passwordResetCodeHash: null,
        passwordResetExpiresAt: null,
        passwordResetAttempts: 0,
      },
    });

    res.json({ ok: true, message: 'Password updated! You can now sign in with your new password.' });
  } catch (err) {
    console.error('[Reset Password]', err);
    res.status(500).json({ error: 'Unable to reset password right now' });
  }
});

router.put('/recovery-pin', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const pin = String(req.body?.recoveryPin || '').trim();
    if (!/^\d{6}$/.test(pin)) {
      res.status(400).json({ error: 'Backup PIN must be exactly 6 digits' });
      return;
    }
    const hash = await bcrypt.hash(pin, 10);
    const prisma = getPrisma();
    await prisma.user.update({
      where: { id: req.user!.id },
      data: { recoveryPinHash: hash },
    });
    res.json({ ok: true, message: '6-digit Backup Recovery PIN saved.' });
  } catch (err) {
    console.error('[Recovery PIN Update]', err);
    res.status(500).json({ error: 'Failed to save backup PIN' });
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
