import { Router } from 'express';
import { buildIceServers } from '../config/env.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';

const router = Router();

router.get('/ice-config', requireAuth, (req: AuthenticatedRequest, res) => {
  const config = buildIceServers(req.user!.id);
  res.json(config);
});

export default router;
