import { listUsers } from '../services/users.service.js';

export const getUsers = async (req, res) => {
  try {
    const users = await listUsers();

    return res.status(200).json({
      status: 'success',
      payload: users,
    });
  } catch (error) {
    console.error(
      'Error inesperado al consultar usuarios:',
      error.name,
      error.message
    );

    return res.status(500).json({
      status: 'error',
      message: 'Error interno del servidor',
    });
  }
};