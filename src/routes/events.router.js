import { Router } from 'express';
import {
  getEvents,
  getEvent,
  createEvent,
  updateEvent,
  changeEventStatus,
} from '../controllers/events.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/authorize.middleware.js';

const router = Router();

const authenticateUser = authenticate('current');
const authorizeEventManagement = authorize('organizer', 'admin');

router.get('/', getEvents);

router.get('/:id', getEvent);

router.post(
  '/',
  authenticateUser,
  authorizeEventManagement,
  createEvent
);

router.put(
  '/:id',
  authenticateUser,
  authorizeEventManagement,
  updateEvent
);

router.patch(
  '/:id/status',
  authenticateUser,
  authorizeEventManagement,
  changeEventStatus
);

export default router;