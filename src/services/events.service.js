import mongoose from 'mongoose';
import {
  getPublishedEvents,
  getEventById,
  saveEvent,
  updateEvent,
} from '../repositories/events.repository.js';
import AppError from '../utils/AppError.js';

const editableFields = [
  'title',
  'description',
  'date',
  'location',
  'capacity',
];

const toEventResponse = (event) => ({
  id: event._id.toString(),
  title: event.title,
  description: event.description,
  date: event.date,
  location: event.location,
  capacity: event.capacity,
  organizer: event.organizer.toString(),
  status: event.status,
});

const validateEventData = (data, partial = false) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AppError('El body debe ser un objeto JSON', 400);
  }

  const changes = {};

  const textFields = {
    title: 150,
    description: 2000,
    location: 200,
  };

  for (const [field, maxLength] of Object.entries(textFields)) {
    const value = data[field];

    if (value === undefined) {
      if (!partial && field !== 'description') {
        throw new AppError(`El campo ${field} es obligatorio`, 400);
      }

      continue;
    }

    if (typeof value !== 'string') {
      throw new AppError(`El campo ${field} debe ser texto`, 400);
    }

    const normalizedValue = value.trim();

    if (field !== 'description' && !normalizedValue) {
      throw new AppError(`El campo ${field} es obligatorio`, 400);
    }

    if (normalizedValue.length > maxLength) {
      throw new AppError(
        `El campo ${field} no puede superar los ${maxLength} caracteres`,
        400
      );
    }

    changes[field] = normalizedValue;
  }

  if (data.date !== undefined) {
    if (
      typeof data.date !== 'string' ||
      !data.date.trim() ||
      Number.isNaN(Date.parse(data.date))
    ) {
      throw new AppError('La fecha debe ser una fecha válida', 400);
    }

    changes.date = new Date(data.date);
  } else if (!partial) {
    throw new AppError('El campo date es obligatorio', 400);
  }

  if (data.capacity !== undefined) {
    if (!Number.isInteger(data.capacity) || data.capacity < 1) {
      throw new AppError(
        'El cupo debe ser un número entero mayor que cero',
        400
      );
    }

    changes.capacity = data.capacity;
  } else if (!partial) {
    throw new AppError('El campo capacity es obligatorio', 400);
  }

  if (partial && Object.keys(changes).length === 0) {
    throw new AppError(
      `Debés enviar al menos uno de estos campos: ${editableFields.join(', ')}`,
      400
    );
  }

  return changes;
};

const getEditableEvent = async (id, user) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new AppError('El ID del evento es inválido', 400);
  }

  const event = await getEventById(id);

  if (!event) {
    throw new AppError('Evento no encontrado', 404);
  }

  const isAdmin = user.role === 'admin';
  const isOwner =
    user.role === 'organizer' &&
    event.organizer.toString() === user.id;

  if (!isAdmin && !isOwner) {
    throw new AppError(
      'No tenés permisos para modificar este evento',
      403
    );
  }

  return event;
};

export const listPublishedEvents = async () => {
  const events = await getPublishedEvents();

  return events.map(toEventResponse);
};

export const createEventForUser = async (data, user) => {
  const eventData = validateEventData(data);

  const event = await saveEvent({
    ...eventData,
    organizer: user.id,
    status: 'published',
  });

  return toEventResponse(event);
};

export const modifyEventForUser = async (id, data, user) => {
  await getEditableEvent(id, user);

  const changes = validateEventData(data, true);
  const updatedEvent = await updateEvent(id, changes);

  if (!updatedEvent) {
    throw new AppError('Evento no encontrado', 404);
  }

  return toEventResponse(updatedEvent);
};

export const cancelEventForUser = async (id, user) => {
  await getEditableEvent(id, user);

  const updatedEvent = await updateEvent(id, {
    status: 'cancelled',
  });

  if (!updatedEvent) {
    throw new AppError('Evento no encontrado', 404);
  }

  return toEventResponse(updatedEvent);
};