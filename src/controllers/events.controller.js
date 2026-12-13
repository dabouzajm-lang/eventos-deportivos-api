import {
  listEvents,
  getEventDetail,
  createEventForUser,
  modifyEventForUser,
  changeEventStatusForUser,
} from '../services/events.service.js';
import AppError from '../utils/AppError.js';

const handleError = (res, error) => {
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      status: 'error',
      message: error.message,
    });
  }

  console.error(
    'Error inesperado en eventos:',
    error.name,
    error.message
  );

  return res.status(500).json({
    status: 'error',
    message: 'Error interno del servidor',
  });
};

export const getEvents = async (req, res) => {
  try {
    const result = await listEvents(req.query);

    return res.status(200).json({
      status: 'success',
      ...result,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const getEvent = async (req, res) => {
  try {
    const event = await getEventDetail(req.params.id);

    return res.status(200).json({
      status: 'success',
      payload: event,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const createEvent = async (req, res) => {
  try {
    const event = await createEventForUser(req.body, req.user);

    return res.status(201).json({
      status: 'success',
      payload: event,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const updateEvent = async (req, res) => {
  try {
    const event = await modifyEventForUser(
      req.params.id,
      req.body,
      req.user
    );

    return res.status(200).json({
      status: 'success',
      payload: event,
    });
  } catch (error) {
    return handleError(res, error);
  }
};

export const changeEventStatus = async (req, res) => {
  try {
    const event = await changeEventStatusForUser(
      req.params.id,
      req.body,
      req.user
    );

    return res.status(200).json({
      status: 'success',
      payload: event,
    });
  } catch (error) {
    return handleError(res, error);
  }
};