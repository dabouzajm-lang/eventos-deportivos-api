import mongoose from 'mongoose';
import {
  getEventsPage,
  getEventById,
  saveEvent,
  updateEvent,
} from '../repositories/events.repository.js';
import AppError from '../utils/AppError.js';

const statuses = ['draft', 'published', 'cancelled', 'finished'];

const transitions = {
  draft: ['published', 'cancelled'],
  published: ['cancelled', 'finished'],
  cancelled: [],
  finished: [],
};

const toEventResponse = (event) => ({
  id: event._id.toString(),
  title: event.title,
  description: event.description,
  category: event.category,
  date: event.date,
  location: event.location,
  capacity: event.capacity,
  price: event.price,
  organizer: event.organizer.toString(),
  status: event.status,
});

const assertObject = (data) => {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AppError('El body debe ser un objeto JSON', 400);
  }
};

const parseDate = (value, field) => {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    Number.isNaN(Date.parse(value))
  ) {
    throw new AppError(`El campo ${field} debe ser una fecha válida`, 400);
  }

  return new Date(value);
};

const validateEventData = (data) => {
  assertObject(data);

  if (Object.hasOwn(data, 'organizer')) {
    throw new AppError('No se puede enviar organizer en el body', 400);
  }

  if (Object.hasOwn(data, 'status')) {
    throw new AppError(
      'El estado se modifica mediante la ruta de cambio de estado',
      400
    );
  }

  const result = {};

  const textFields = {
    title: 150,
    description: 2000,
    category: 80,
    location: 200,
  };

  for (const [field, maxLength] of Object.entries(textFields)) {
    const value = data[field];

    if (typeof value !== 'string' || !value.trim()) {
      throw new AppError(
        `El campo ${field} es obligatorio y debe ser texto`,
        400
      );
    }

    const normalized = value.trim();

    if (normalized.length > maxLength) {
      throw new AppError(
        `El campo ${field} no puede superar los ${maxLength} caracteres`,
        400
      );
    }

    result[field] =
      field === 'category' ? normalized.toLowerCase() : normalized;
  }

  result.date = parseDate(data.date, 'date');

  if (result.date.getTime() <= Date.now()) {
    throw new AppError('La fecha del evento debe ser futura', 400);
  }

  if (!Number.isSafeInteger(data.capacity) || data.capacity <= 0) {
    throw new AppError(
      'El cupo debe ser un número entero seguro mayor que cero',
      400
    );
  }

  if (
    typeof data.price !== 'number' ||
    !Number.isFinite(data.price) ||
    data.price < 0
  ) {
    throw new AppError(
      'El precio debe ser un número finito mayor o igual que cero',
      400
    );
  }

  result.capacity = data.capacity;
  result.price = data.price;

  return result;
};

const findEventOrFail = async (id) => {
  if (!mongoose.isObjectIdOrHexString(id)) {
    throw new AppError('El ID del evento es inválido', 400);
  }

  const event = await getEventById(id);

  if (!event) {
    throw new AppError('Evento no encontrado', 404);
  }

  return event;
};

const getEditableEvent = async (id, user) => {
  if (!user) {
    throw new AppError('No autenticado', 401);
  }

  const event = await findEventOrFail(id);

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

  if (['cancelled', 'finished'].includes(event.status)) {
    throw new AppError(
      'No se puede modificar un evento cancelado o finalizado',
      400
    );
  }

  return event;
};

const parsePositiveInteger = (value, field, defaultValue, max) => {
  if (value === undefined) {
    return defaultValue;
  }

  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    throw new AppError(
      `El parámetro ${field} debe ser un entero positivo`,
      400
    );
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed > max) {
    throw new AppError(
      `El parámetro ${field} no puede superar ${max}`,
      400
    );
  }

  return parsed;
};

const parseListQuery = (query) => {
  const allowedParams = [
    'status',
    'category',
    'location',
    'dateFrom',
    'dateTo',
    'page',
    'limit',
    'sort',
  ];

  for (const [key, value] of Object.entries(query)) {
    if (!allowedParams.includes(key) || typeof value !== 'string') {
      throw new AppError(`Parámetro de consulta inválido: ${key}`, 400);
    }
  }

  const filter = {};

  if (query.status !== undefined) {
    if (!statuses.includes(query.status)) {
      throw new AppError('El estado del filtro es inválido', 400);
    }

    filter.status = query.status;
  }

  for (const field of ['category', 'location']) {
    if (query[field] !== undefined) {
      const value = query[field].trim();
      const maxLength = field === 'category' ? 80 : 200;

      if (!value || value.length > maxLength) {
        throw new AppError(`El filtro ${field} es inválido`, 400);
      }

      filter[field] =
        field === 'category' ? value.toLowerCase() : value;
    }
  }

  if (query.dateFrom !== undefined || query.dateTo !== undefined) {
    filter.date = {};

    if (query.dateFrom !== undefined) {
      filter.date.$gte = parseDate(query.dateFrom, 'dateFrom');
    }

    if (query.dateTo !== undefined) {
      filter.date.$lte = parseDate(query.dateTo, 'dateTo');
    }

    if (
      filter.date.$gte &&
      filter.date.$lte &&
      filter.date.$gte > filter.date.$lte
    ) {
      throw new AppError('dateFrom no puede ser posterior a dateTo', 400);
    }
  }

  const page = parsePositiveInteger(
    query.page,
    'page',
    1,
    Number.MAX_SAFE_INTEGER
  );

  const limit = parsePositiveInteger(query.limit, 'limit', 10, 100);

  if (!Number.isSafeInteger((page - 1) * limit)) {
    throw new AppError('La página solicitada es demasiado grande', 400);
  }

  const sortValue = query.sort ?? 'date';
  const descending = sortValue.startsWith('-');
  const sortField = descending ? sortValue.slice(1) : sortValue;

  if (!['date', 'price', 'title', 'createdAt'].includes(sortField)) {
    throw new AppError('El campo de ordenamiento es inválido', 400);
  }

  const direction = descending ? -1 : 1;

  return {
    filter,
    page,
    limit,
    sort: {
      [sortField]: direction,
      _id: direction,
    },
  };
};

export const listEvents = async (query = {}) => {
  const options = parseListQuery(query);
  const { events, total } = await getEventsPage(options);

  return {
    data: events.map(toEventResponse),
    page: options.page,
    limit: options.limit,
    total,
    totalPages: Math.ceil(total / options.limit),
  };
};

export const getEventDetail = async (id) => {
  const event = await findEventOrFail(id);

  return toEventResponse(event);
};

export const createEventForUser = async (data, user) => {
  if (!user) {
    throw new AppError('No autenticado', 401);
  }

  if (!['organizer', 'admin'].includes(user.role)) {
    throw new AppError(
      'No tenés permisos para realizar esta acción',
      403
    );
  }

  const eventData = validateEventData(data);

  const event = await saveEvent({
    ...eventData,
    organizer: user.id,
    status: 'draft',
  });

  return toEventResponse(event);
};

export const modifyEventForUser = async (id, data, user) => {
  await getEditableEvent(id, user);

  const changes = validateEventData(data);
  const event = await updateEvent(id, changes);

  if (!event) {
    throw new AppError('Evento no encontrado', 404);
  }

  return toEventResponse(event);
};

export const changeEventStatusForUser = async (id, data, user) => {
  const event = await getEditableEvent(id, user);

  assertObject(data);

  if (
    Object.keys(data).length !== 1 ||
    !Object.hasOwn(data, 'status') ||
    !statuses.includes(data.status)
  ) {
    throw new AppError(
      'Debés enviar únicamente un campo status válido',
      400
    );
  }

  const nextStatus = data.status;

  if (!transitions[event.status]?.includes(nextStatus)) {
    throw new AppError(
      `No se permite cambiar de ${event.status} a ${nextStatus}`,
      400
    );
  }

  const eventDate = new Date(event.date).getTime();

  if (nextStatus === 'published' && eventDate <= Date.now()) {
    throw new AppError(
      'No se puede publicar un evento cuya fecha ya pasó',
      400
    );
  }

  if (nextStatus === 'finished' && eventDate > Date.now()) {
    throw new AppError(
      'No se puede finalizar un evento antes de su fecha',
      400
    );
  }

  const updatedEvent = await updateEvent(id, {
    status: nextStatus,
  });

  if (!updatedEvent) {
    throw new AppError('Evento no encontrado', 404);
  }

  return toEventResponse(updatedEvent);
};