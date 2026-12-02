import Event from '../models/Event.js';

export const findPublishedEvents = async () => {
  return Event.find({ status: 'published' })
    .sort({ date: 1 })
    .exec();
};

export const findEventById = async (id) => {
  return Event.findById(id).exec();
};

export const createEvent = async (eventData) => {
  return Event.create(eventData);
};

export const updateEventById = async (id, changes) => {
  return Event.findByIdAndUpdate(
    id,
    { $set: changes },
    {
      new: true,
      runValidators: true,
    }
  ).exec();
};