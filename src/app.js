import express from 'express';
import cookieParser from 'cookie-parser';
import passport, {
  configurePassport,
} from './config/passport.config.js';
import healthRouter from './routes/health.router.js';
import eventsRouter from './routes/events.router.js';
import sessionsRouter from './routes/sessions.router.js';
import usersRouter from './routes/users.router.js';


const app = express();

app.use(express.json());
app.use(cookieParser());

configurePassport();

app.use(passport.initialize());

app.use('/api/users', usersRouter);
app.use('/api/health', healthRouter);
app.use('/api/events', eventsRouter);
app.use('/api/sessions', sessionsRouter);

export default app;