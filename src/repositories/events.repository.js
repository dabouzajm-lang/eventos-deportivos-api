import {
  findEvents,
  countEvents,
  findEventById,
  createEvent,
  updateEventById,
} from '../dao/events.dao.js';

export const getEventsPage = async ({
  filter,
  sort,
  page,
  limit,
}) => {
  const skip = (page - 1) * limit;

  const [events, total] = await Promise.all([
    findEvents({
      filter,
      sort,
      skip,
      limit,
    }),
    countEvents(filter),
  ]);

  return {
    events,
    total,
  };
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