import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { env } from '../config/env.js';

export const UPLOADS_ROOT = env.uploadDir;

if (!fs.existsSync(UPLOADS_ROOT)) {
  fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
}

const ALLOWED_IMAGE_MIME = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const ALLOWED_MEDIA_MIME = new Set([
  ...ALLOWED_IMAGE_MIME,
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
]);

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'audio/webm': '.webm',
  'audio/ogg': '.ogg',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'audio/wav': '.wav',
};

function createStorage(subfolder: string) {
  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      const targetDir = path.join(UPLOADS_ROOT, subfolder);
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      cb(null, targetDir);
    },
    filename: (_req, file, cb) => {
      const ext = EXT_BY_MIME[file.mimetype] || path.extname(file.originalname) || '.bin';
      const unique = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
      cb(null, unique);
    },
  });
}

export const imageUpload = multer({
  storage: createStorage('images'),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, WEBP, or GIF images are allowed'));
    }
  },
});

export const chatMediaUpload = multer({
  storage: createStorage('chat'),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MEDIA_MIME.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported media format for chat upload'));
    }
  },
});

/**
 * Safely deletes a previously uploaded file inside UPLOADS_ROOT given its API URL (/api/uploads/<folder>/<file>).
 */
export function deleteUploadedFileByUrl(mediaUrl: string | null | undefined): void {
  if (!mediaUrl || !mediaUrl.startsWith('/api/uploads/')) return;
  const parts = mediaUrl.replace('/api/uploads/', '').split('/');
  if (parts.length !== 2) return;
  const [folder, filename] = parts;
  if (!['images', 'chat'].includes(folder)) return;
  const safeName = path.basename(filename);
  if (safeName !== filename) return;

  const target = path.join(UPLOADS_ROOT, folder, safeName);
  try {
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
  } catch {
    // Non-fatal cleanup error
  }
}
