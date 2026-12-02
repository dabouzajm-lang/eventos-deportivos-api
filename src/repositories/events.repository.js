import {
  findPublishedEvents,
  findEventById,
  createEvent,
  updateEventById,
} from '../dao/events.dao.js';

export const getPublishedEvents = async () => {
  return findPublishedEvents();
};

export const getEventById = async (id) => {
  return findEventById(id);
};

export const saveEvent = async (eventData) => {
  return createEvent(eventData);
};

export const updateEvent = async (id, changes) => {
  return updateEventById(id, changes);
};