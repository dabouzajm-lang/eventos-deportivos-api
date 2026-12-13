import Event from '../models/Event.js';

export const findEvents = async ({
  filter,
  sort,
  skip,
  limit,
}) => {
  return Event.find(filter)
    .sort(sort)
    .skip(skip)
    .limit(limit)
    .exec();
};

export const countEvents = async (filter) => {
  return Event.countDocuments(filter).exec();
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
      returnDocument: 'after',
      runValidators: true,
    }
  ).exec();
};