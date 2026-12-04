import { Router } from 'express';
import { getUsers } from '../controllers/users.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/authorize.middleware.js';

const router = Router();

router.get(
  '/',
  authenticate('current'),
  authorize('admin'),
  getUsers
);

export default router;