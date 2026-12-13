import { before, beforeEach, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';

let mongo;
let app;
let User;
let Event;
let authorize;

const agents = {};
const users = {};

const futureDate = (days = 30) =>
  new Date(Date.now() + days * 86400000).toISOString();

const validEvent = (overrides = {}) => ({
  title: 'Clinica de voley',
  description: 'Tecnica de recepcion y defensa',
  category: 'workshop',
  date: futureDate(),
  location: 'Club deportivo',
  capacity: 24,
  price: 5000,
  ...overrides,
});

const createEvent = async (agent = agents.owner, overrides = {}) => {
  const response = await agent
    .post('/api/events')
    .send(validEvent(overrides))
    .expect(201);

  return response.body.payload;
};

before(async () => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '8080';
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.JWT_EXPIRES_IN = '1h';

  mongo = await MongoMemoryServer.create();

  process.env.MONGO_URL = mongo.getUri('eventos_tests');

  // Importar app después de definir las variables de prueba.
  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/models/User.js'));
  ({ default: Event } = await import('../src/models/Event.js'));
  ({ authorize } = await import(
    '../src/middlewares/authorize.middleware.js'
  ));

  // Conexión directa a la instancia temporal.
  // No se importa server.js ni se usa database.config.js.
  await mongoose.connect(process.env.MONGO_URL);

  await User.init();
  await Event.init();

  const accounts = [
    ['user', 'user'],
    ['owner', 'organizer'],
    ['other', 'organizer'],
    ['admin', 'admin'],
  ];

  for (const [name, role] of accounts) {
    const email = `${name}@example.com`;
    const agent = request.agent(app);

    const registration = await agent
      .post('/api/sessions/register')
      .send({
        first_name: 'Prueba',
        last_name: name,
        email,
        password: 'Secreta123',
        role: 'admin',
      })
      .expect(201);

    assert.equal(registration.body.payload.role, 'user');
    assert.equal('password' in registration.body.payload, false);

    const id = registration.body.payload.id;

    // Preparación de roles desde la base temporal.
    await User.updateOne({ _id: id }, { $set: { role } });

    await agent
      .post('/api/sessions/login')
      .send({ email, password: 'Secreta123' })
      .expect(200);

    agents[name] = agent;
    users[name] = { id, email, role };
  }
});

beforeEach(async () => {
  // Solo se limpia la colección de eventos de la instancia temporal.
  await Event.deleteMany({});
});

after(async () => {
  try {
    await mongoose.disconnect();
  } finally {
    if (mongo) {
      await mongo.stop();
    }
  }
});

test('authorize distingue 401, 403 y acceso permitido', async () => {
  const middlewareApp = express();

  middlewareApp.get(
    '/without-session',
    authorize('admin'),
    (req, res) => res.sendStatus(200)
  );

  middlewareApp.get(
    '/organizer',
    (req, res, next) => {
      req.user = { role: 'organizer' };
      next();
    },
    authorize('admin'),
    (req, res) => res.sendStatus(200)
  );

  middlewareApp.get(
    '/admin',
    (req, res, next) => {
      req.user = { role: 'admin' };
      next();
    },
    authorize('admin'),
    (req, res) => res.sendStatus(200)
  );

  await request(middlewareApp).get('/without-session').expect(401);
  await request(middlewareApp).get('/organizer').expect(403);
  await request(middlewareApp).get('/admin').expect(200);
});

test('rutas privadas sin cookie responden 401', async () => {
  await request(app).post('/api/events').send(validEvent()).expect(401);
  await request(app).get('/api/users').expect(401);
  await request(app).get('/api/sessions/current').expect(401);
});

test('current rechaza una cookie con token inválido', async () => {
  const response = await request(app)
    .get('/api/sessions/current')
    .set('Cookie', 'currentUser=token-invalido')
    .expect(401);

  assert.equal(response.body.message, 'No autenticado');
});

test('user no puede crear eventos', async () => {
  const response = await agents.user
    .post('/api/events')
    .send(validEvent())
    .expect(403);

  assert.equal(
    response.body.message,
    'No tenés permisos para realizar esta acción'
  );
  assert.equal(await Event.countDocuments(), 0);
});

test('organizer crea un borrador con propietario y campos correctos', async () => {
  const event = await createEvent(agents.owner, {
    category: ' WORKSHOP ',
  });

  assert.equal(event.status, 'draft');
  assert.equal(event.category, 'workshop');
  assert.equal(event.organizer, users.owner.id);
  assert.equal(event.price, 5000);

  const stored = await Event.findById(event.id);

  assert.equal(stored.organizer.toString(), users.owner.id);
});

test('crear rechaza organizer o status enviados en el body', async () => {
  for (const extra of [
    { organizer: users.other.id },
    { status: 'published' },
  ]) {
    await agents.owner
      .post('/api/events')
      .send(validEvent(extra))
      .expect(400);
  }

  assert.equal(await Event.countDocuments(), 0);
});

test('crear rechaza fecha pasada, cupo cero y precio negativo', async () => {
  const invalidCases = [
    { date: new Date(Date.now() - 86400000).toISOString() },
    { capacity: 0 },
    { price: -1 },
  ];

  for (const invalid of invalidCases) {
    await agents.owner
      .post('/api/events')
      .send(validEvent(invalid))
      .expect(400);
  }

  assert.equal(await Event.countDocuments(), 0);
});

test('crear exige description, category y location', async () => {
  for (const field of ['description', 'category', 'location']) {
    const body = validEvent();
    delete body[field];

    await agents.owner.post('/api/events').send(body).expect(400);
  }
});

test('organizer puede actualizar su evento mediante PUT', async () => {
  const event = await createEvent();

  const response = await agents.owner
    .put(`/api/events/${event.id}`)
    .send(validEvent({ title: 'Titulo actualizado', capacity: 30 }))
    .expect(200);

  assert.equal(response.body.payload.title, 'Titulo actualizado');
  assert.equal(response.body.payload.capacity, 30);
  assert.equal(response.body.payload.organizer, users.owner.id);
  assert.equal(response.body.payload.status, 'draft');
});

test('organizer no puede actualizar un evento ajeno', async () => {
  const event = await createEvent();

  await agents.other
    .put(`/api/events/${event.id}`)
    .send(validEvent({ title: 'Cambio no autorizado' }))
    .expect(403);

  const stored = await Event.findById(event.id);
  assert.equal(stored.title, event.title);
});

test('admin puede actualizar un evento ajeno sin cambiar propietario', async () => {
  const event = await createEvent();

  const response = await agents.admin
    .put(`/api/events/${event.id}`)
    .send(validEvent({ title: 'Cambio administrativo' }))
    .expect(200);

  assert.equal(response.body.payload.title, 'Cambio administrativo');
  assert.equal(response.body.payload.organizer, users.owner.id);
});

test('cancelar conserva el evento y bloquea cambios incluso para admin', async () => {
  const event = await createEvent();

  const cancellation = await agents.owner
    .patch(`/api/events/${event.id}/status`)
    .send({ status: 'cancelled' })
    .expect(200);

  assert.equal(cancellation.body.payload.status, 'cancelled');

  await agents.admin
    .put(`/api/events/${event.id}`)
    .send(validEvent())
    .expect(400);

  await agents.admin
    .patch(`/api/events/${event.id}/status`)
    .send({ status: 'published' })
    .expect(400);

  const stored = await Event.findById(event.id);

  assert.ok(stored);
  assert.equal(stored.status, 'cancelled');
});

test('un organizador ajeno tampoco puede cambiar el estado', async () => {
  const event = await createEvent();

  await agents.other
    .patch(`/api/events/${event.id}/status`)
    .send({ status: 'cancelled' })
    .expect(403);

  assert.equal((await Event.findById(event.id)).status, 'draft');
});

test('publicación válida y rechazo de estados o transiciones inválidas', async () => {
  const event = await createEvent();

  await agents.owner
    .patch(`/api/events/${event.id}/status`)
    .send({ status: 'published' })
    .expect(200);

  await agents.owner
    .patch(`/api/events/${event.id}/status`)
    .send({ status: 'draft' })
    .expect(400);

  await agents.owner
    .patch(`/api/events/${event.id}/status`)
    .send({ status: 'finished' })
    .expect(400);

  await agents.owner
    .patch(`/api/events/${event.id}/status`)
    .send({ status: 'unknown' })
    .expect(400);
});

test('no permite publicar un borrador cuya fecha ya pasó', async () => {
  const event = await createEvent();

  // Simula el paso del tiempo sobre un documento existente.
  await Event.updateOne(
    { _id: event.id },
    { $set: { date: new Date(Date.now() - 86400000) } }
  );

  await agents.owner
    .patch(`/api/events/${event.id}/status`)
    .send({ status: 'published' })
    .expect(400);
});

test('finished es terminal y no permite volver a publicar', async () => {
  const event = await createEvent();

  await agents.owner
    .patch(`/api/events/${event.id}/status`)
    .send({ status: 'published' })
    .expect(200);

  await Event.updateOne(
    { _id: event.id },
    { $set: { date: new Date(Date.now() - 86400000) } }
  );

  await agents.owner
    .patch(`/api/events/${event.id}/status`)
    .send({ status: 'finished' })
    .expect(200);

  await agents.admin
    .patch(`/api/events/${event.id}/status`)
    .send({ status: 'published' })
    .expect(400);
});

test('listado aplica filtros, rango, orden y segunda página con datos', async () => {
  const matching = Array.from({ length: 7 }, (_, index) => ({
    ...validEvent({
      title: `Workshop ${index + 1}`,
      date: futureDate(index + 10),
      price: index * 100,
    }),
    organizer: users.owner.id,
    status: 'published',
  }));

  const excluded = [
    { category: 'tournament' },
    { location: 'Otro club' },
    { status: 'draft' },
    { date: futureDate(50) },
  ].map((overrides) => ({
    ...validEvent(),
    organizer: users.owner.id,
    status: 'published',
    ...overrides,
  }));

  await Event.insertMany([...matching, ...excluded]);

  const response = await request(app)
    .get('/api/events')
    .query({
      status: 'published',
      category: 'workshop',
      location: 'Club deportivo',
      dateFrom: futureDate(9),
      dateTo: futureDate(20),
      page: 2,
      limit: 5,
      sort: 'date',
    })
    .expect(200);

  assert.equal(response.body.page, 2);
  assert.equal(response.body.limit, 5);
  assert.equal(response.body.total, 7);
  assert.equal(response.body.totalPages, 2);
  assert.deepEqual(
    response.body.data.map((event) => event.title),
    ['Workshop 6', 'Workshop 7']
  );

  const descending = await request(app)
    .get('/api/events')
    .query({
      status: 'published',
      category: 'workshop',
      location: 'Club deportivo',
      dateFrom: futureDate(9),
      dateTo: futureDate(20),
      limit: 2,
      sort: '-price',
    })
    .expect(200);

  assert.deepEqual(
    descending.body.data.map((event) => event.price),
    [600, 500]
  );
});

test('listado rechaza paginación, filtros y orden inválidos', async () => {
  for (const query of [
    { page: 0 },
    { limit: 101 },
    { sort: 'password' },
    { status: 'unknown' },
    { dateFrom: 'fecha-invalida' },
    { dateFrom: futureDate(20), dateTo: futureDate(10) },
  ]) {
    await request(app).get('/api/events').query(query).expect(400);
  }
});

test('detalle público responde 200, ID inválido 400 e inexistente 404', async () => {
  const event = await createEvent();

  const response = await request(app)
    .get(`/api/events/${event.id}`)
    .expect(200);

  assert.equal(response.body.payload.id, event.id);

  await request(app).get('/api/events/id-invalido').expect(400);

  const missingId = new mongoose.Types.ObjectId().toString();

  await request(app).get(`/api/events/${missingId}`).expect(404);
});

test('ruta administrativa responde 403 para organizer y 200 para admin', async () => {
  await agents.owner.get('/api/users').expect(403);

  const response = await agents.admin.get('/api/users').expect(200);

  assert.equal(response.body.payload.length, 4);

  for (const user of response.body.payload) {
    assert.equal('password' in user, false);
  }
});

test('logout elimina la cookie y current vuelve a responder 401', async () => {
  const agent = request.agent(app);

  await agent
    .post('/api/sessions/login')
    .send({
      email: users.user.email,
      password: 'Secreta123',
    })
    .expect(200);

  await agent.get('/api/sessions/current').expect(200);
  await agent.post('/api/sessions/logout').expect(200);
  await agent.get('/api/sessions/current').expect(401);
});