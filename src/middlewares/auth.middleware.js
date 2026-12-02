import passport from '../config/passport.config.js';

export const authenticate = (strategy) => {
  return (req, res, next) => {
    const isRegisterStrategy = strategy === 'register';

    passport.authenticate(
      strategy,
      {
        session: false,
        badRequestMessage: isRegisterStrategy
          ? 'Faltan campos obligatorios'
          : 'Credenciales inválidas',
      },
      (error, user, info) => {
        if (error) {
          console.error(
            `Error en la estrategia ${strategy}:`,
            error.name,
            error.message
          );

          return res.status(500).json({
            status: 'error',
            message: 'Error interno del servidor',
          });
        }

        if (!user) {
          if (isRegisterStrategy) {
            return res.status(info?.statusCode ?? 400).json({
              status: 'error',
              message: info?.message ?? 'Faltan campos obligatorios',
            });
          }

          return res.status(401).json({
            status: 'error',
            message: strategy === 'current'
              ? 'No autenticado'
              : 'Credenciales inválidas',
          });
        }

        req.user = user;

        return next();
      }
    )(req, res, next);
  };
};

export const auth = authenticate('current');