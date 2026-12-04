import { getAllUsers } from '../repositories/users.repository.js';

export const listUsers = async () => {
  const users = await getAllUsers();

  return users.map((user) => ({
    id: user._id.toString(),
    first_name: user.first_name,
    last_name: user.last_name,
    email: user.email,
    role: user.role,
  }));
};