import User from '../models/User.js';

export const findUserByEmail = async (email) => {
  return User.findOne({ email }).exec();
};

export const createUser = async (userData) => {
  return User.create(userData);
};

export const findUserByEmailWithPassword = async (email) => {
  return User.findOne({ email }).select('+password').exec();
};

export const findAllUsers = async () => {
  return User.find()
    .select('first_name last_name email role')
    .sort({ email: 1 })
    .exec();
};