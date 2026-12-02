import passport from 'passport';
import passportLocal from 'passport-local';
import passportJwt from 'passport-jwt';
import { env } from './env.config.js';
import {
  registerUser,
  loginUser,
} from '../services/sessions.service.js';
import AppError from '../utils/AppError.js';

const LocalStrategy = passportLocal.Strategy;
const JwtStrategy = passportJwt.Strategy;

const cookieExtractor = (req) => {
  const token = req?.cookies?.currentUser;

  return typeof token === 'string' ? token : null;
};

const configureRegisterStrategy = () => {
  passport.use(
    'register',
    new LocalStrategy(
      {
        usernameField: 'email',
        passwordField: 'password',
        passReqToCallback: true,
      },
      async (req, email, password, done) => {
        try {
          const user = await registerUser({
            ...req.body,
            email,
            password,
          });

          return done(null, user);
        } catch (error) {
          if (error instanceof AppError) {
            return done(null, false, {
              statusCode: error.statusCode,
              message: error.message,
            });
          }

          return done(error);
        }
      }
    )
  );
};

const configureLoginStrategy = () => {
  passport.use(
    'login',
    new LocalStrategy(
      {
        usernameField: 'email',
        passwordField: 'password',
      },
      async (email, password, done) => {
        try {
          const user = await loginUser({ email, password });

          return done(null, user);
        } catch (error) {
          if (error instanceof AppError) {
            return done(null, false, {
              statusCode: error.statusCode,
              message: error.message,
            });
          }

          return done(error);
        }
      }
    )
  );
};

const configureCurrentStrategy = () => {
  passport.use(
    'current',
    new JwtStrategy(
      {
        jwtFromRequest: cookieExtractor,
        secretOrKey: env.jwtSecret,
        algorithms: ['HS256'],
        ignoreExpiration: false,
      },
      (payload, done) => {
        if (
          typeof payload.id !== 'string' ||
          typeof payload.email !== 'string' ||
          !['user', 'organizer', 'admin'].includes(payload.role)
        ) {
          return done(null, false);
        }

        return done(null, {
          id: payload.id,
          email: payload.email,
          role: payload.role,
        });
      }
    )
  );
};

export const configurePassport = () => {
  configureRegisterStrategy();
  configureLoginStrategy();
  configureCurrentStrategy();
};

export default passport;