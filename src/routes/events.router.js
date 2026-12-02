import { Router } from 'express';
import {
  getEvents,
  createEvent,
  updateEvent,
  cancelEvent,
} from '../controllers/events.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/authorize.middleware.js';

const router = Router();

const authenticateUser = authenticate('current');
const authorizeEventManagement = authorize('organizer', 'admin');

router.get('/', getEvents);

router.post(
  '/',
  authenticateUser,
  authorizeEventManagement,
  createEvent
);

router.patch(
  '/:id',
  authenticateUser,
  authorizeEventManagement,
  updateEvent
);

router.patch(
  '/:id/cancel',
  authenticateUser,
  authorizeEventManagement,
  cancelEvent
);

export default router;