# Eventos Deportivos API

API REST para una plataforma de eventos deportivos e inscripciones, desarrollada durante el curso Desarrollo Avanzado de Backend II.

La temática contempla torneos, encuentros y clínicas deportivas.

La preentrega 6 completa la gestión de eventos con validaciones de negocio, estados, permisos por rol y propiedad, filtros, paginación, ordenamiento y pruebas automatizadas.

## Tecnologías

- Node.js 22 o superior.
- Express y módulos ESM.
- MongoDB y Mongoose.
- Passport, passport-local y passport-jwt.
- bcrypt, jsonwebtoken, cookie-parser y dotenv.
- Pruebas con node:test, Supertest y mongodb-memory-server.

## Instalación

```bash
git clone https://github.com/dabouzajm-lang/eventos-deportivos-api.git
cd eventos-deportivos-api
npm ci
```

## Configuración

Crear `.env` tomando como referencia `.env.example`.

PowerShell:

```powershell
Copy-Item .env.example .env
```

Git Bash, Linux o macOS:

```bash
cp .env.example .env
```

Contenido de ejemplo:

```dotenv
PORT=8080
NODE_ENV=development
MONGO_URL=mongodb://127.0.0.1:27017/eventos_deportivos
JWT_SECRET=reemplazar_por_un_secreto_propio
JWT_EXPIRES_IN=1h
```

| Variable | Descripción |
| --- | --- |
| `PORT` | Puerto HTTP. Por defecto, 8080. Entero entre 1 y 65535. |
| `NODE_ENV` | En producción activa Secure en la cookie y requiere HTTPS. |
| `MONGO_URL` | Cadena de conexión a MongoDB. Obligatoria para ejecutar el servidor. |
| `JWT_SECRET` | Secreto privado y aleatorio de al menos 32 bytes. Reemplazar el valor de ejemplo. |
| `JWT_EXPIRES_IN` | Duración del JWT, por ejemplo `1h` o `30m`. Por defecto, `1h`. |

Generar un secreto aleatorio:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Guardar el resultado únicamente en `.env`.

La aplicación valida la presencia y longitud mínima de JWT_SECRET al iniciar. El secreto debe ser aleatorio y privado.

`.gitignore` excluye `.env`, node_modules y logs.

### MongoDB

Para Atlas, configurar la cadena del clúster, un usuario de base de datos y el acceso de red para la IP de la aplicación.

La URL local requiere MongoDB ejecutándose en el puerto 27017.

El servidor selecciona la base `eventos_deportivos` mediante dbName en `src/config/database.config.js`. Utiliza las colecciones users y events.

Los eventos creados en entregas anteriores pueden no contener category, price o una descripción válida. El cambio de esquema no migra automáticamente esos documentos. Para probar esta entrega, crear eventos nuevos con todos los campos requeridos.

## Ejecución

Desarrollo:

```bash
npm run dev
```

Sin reinicio automático:

```bash
npm start
```

La aplicación conecta con MongoDB antes de levantar el servidor HTTP.

URL predeterminada:

```text
http://localhost:8080
```

## Arquitectura

| Ubicación | Responsabilidad |
| --- | --- |
| `src/app.js` | Configuración de Express, cookies, Passport y routers. |
| `src/server.js` | Conexión a MongoDB y arranque HTTP. |
| `src/config/` | Entorno, base de datos y estrategias de Passport. |
| `src/routes/` | Endpoints y aplicación de middlewares. |
| `src/controllers/` | Request/response, generación del JWT y cookie de login. |
| `src/services/` | Validaciones de negocio, filtros, estados y propiedad. |
| `src/repositories/` | Operaciones de acceso a usuarios y eventos. |
| `src/dao/` | Consultas a MongoDB mediante Mongoose. |
| `src/models/` | Modelos User y Event. |
| `src/middlewares/` | Autenticación y autorización reutilizables. |
| `src/utils/` | Helpers de bcrypt, JWT y errores. |
| `tests/` | Pruebas automatizadas de autorización e integración. |

Las operaciones recorren controller → service → repository → DAO → modelo.

Los filtros y reglas de negocio se validan en services. MongoDB aplica filtros, ordenamiento, skip y limit. El conteo utiliza el mismo filtro que la consulta paginada.

## Autenticación

Las estrategias se centralizan en `src/config/passport.config.js`.

| Estrategia | Implementación | Responsabilidad |
| --- | --- | --- |
| register | passport-local | Registro con validaciones, normalización, bcrypt y unicidad. |
| login | passport-local | Validación de credenciales. |
| current | passport-jwt | Verificación del JWT extraído de currentUser. |

Registro y login usan email como usernameField. Registro utiliza passReqToCallback para acceder al nombre y apellido.

Las estrategias delegan en servicios. El controlador de login genera el JWT y establece la cookie.

Las autenticaciones usan session: false y asignan el usuario a req.user.

La configuración permite incorporar proveedores externos como Google o GitHub sin modificar app.js. Esos proveedores todavía no están implementados.

### JWT y cookie

El JWT contiene id, email y role, además de las marcas temporales de emisión y vencimiento.

La cookie currentUser utiliza:

- HttpOnly.
- SameSite=Lax.
- Path=/.
- Secure únicamente en producción.
- maxAge calculado a partir del vencimiento del JWT.

Las contraseñas no se incluyen en respuestas ni tokens.

El rol utilizado es el incluido en el JWT al iniciar sesión. Después de cambiar un rol en MongoDB, repetir el login. Los tokens anteriores conservan su rol hasta vencer.

Logout elimina la cookie del cliente. No existe una lista de revocación de tokens.

## Modelos

### User

| Campo | Características |
| --- | --- |
| first_name | Texto obligatorio. |
| last_name | Texto obligatorio. |
| email | Obligatorio, normalizado e indexado como único. |
| password | Hash bcrypt, excluido por defecto de las consultas. |
| role | user, organizer o admin. Default user. |

El registro público siempre asigna user, aunque el body incluya otro rol.

El email se normaliza con trim y lowercase. La contraseña requiere al menos ocho caracteres sin contar espacios exteriores y un máximo de 72 bytes en UTF-8.

La unicidad se controla mediante consulta previa e índice único.

### Event

| Campo | Características |
| --- | --- |
| title | Texto obligatorio, hasta 150 caracteres. |
| description | Texto obligatorio, hasta 2000 caracteres. |
| category | Texto obligatorio, hasta 80 caracteres, normalizado a minúsculas. |
| date | Fecha obligatoria. Debe ser futura al crear o actualizar datos. |
| location | Texto obligatorio, hasta 200 caracteres. |
| capacity | Entero seguro obligatorio mayor que cero. |
| price | Número finito obligatorio mayor o igual que cero. |
| organizer | ObjectId obligatorio que referencia a User. Inmutable. |
| status | draft, published, cancelled o finished. Default draft. |

Incluye timestamps e índice compuesto por status y date.

## Roles y permisos

| Acción | user | organizer | admin |
| --- | --- | --- | --- |
| Listar y consultar eventos | Sí | Sí | Sí |
| Crear eventos | No | Sí | Sí |
| Actualizar datos de eventos propios | No | Sí | Sí |
| Cambiar estado de eventos propios | No | Sí | Sí |
| Actualizar eventos ajenos o cambiar su estado | No | No | Sí |
| Consultar todos los usuarios | No | No | Sí |
| Consultar su sesión | Sí | Sí | Sí |

Las consultas de eventos son públicas, incluso sin sesión.

Las reglas de estado también se aplican a admin. Ningún rol puede modificar eventos cancelled o finished.

### Middlewares

Primero se ejecuta authenticate('current') y después authorize(...allowedRoles).

El middleware controla el rol. El servicio consulta el evento y valida su propiedad antes de permitir modificaciones o cambios de estado.

### Errores

| Código | Significado |
| --- | --- |
| 400 | Datos, filtros, ID o transición de estado inválidos. |
| 401 | Falta una sesión válida. |
| 403 | Usuario autenticado sin permiso por rol o propiedad. |
| 404 | Evento inexistente. |
| 409 | Email duplicado en el registro. |
| 500 | Error interno inesperado. |

Sin sesión:

```json
{"status":"error","message":"No autenticado"}
```

Rol insuficiente:

```json
{"status":"error","message":"No tenés permisos para realizar esta acción"}
```

Evento ajeno para organizer:

```json
{"status":"error","message":"No tenés permisos para modificar este evento"}
```

## Reglas de negocio de eventos

- La creación requiere todos los campos editables.
- Los eventos nuevos se crean en draft.
- organizer se asigna desde req.user.id.
- Enviar organizer o status en el body de creación o actualización devuelve 400.
- PUT requiere title, description, category, date, location, capacity y price.
- Crear o actualizar datos requiere fecha futura.
- capacity debe ser un entero seguro mayor que cero.
- price debe ser finito y mayor o igual que cero.
- Solo el organizer propietario o admin pueden modificar datos o estados.
- cancelled y finished son estados terminales.
- Cancelar cambia status a cancelled y conserva el documento.
- No existe eliminación física mediante la API.

### Transiciones permitidas

| Estado actual | Estados siguientes |
| --- | --- |
| draft | published, cancelled |
| published | cancelled, finished |
| cancelled | Ninguno |
| finished | Ninguno |

Publicar requiere que la fecha siga siendo futura.

Finalizar requiere que la fecha haya llegado. La fecha representa el inicio del evento, porque el modelo todavía no incluye una fecha de finalización.

El paso del tiempo no modifica automáticamente status. El cambio a finished se solicita mediante el endpoint correspondiente.

## Rutas

| Método | Ruta | Acceso |
| --- | --- | --- |
| GET | `/api/health` | Público |
| GET | `/api/sessions` | Público |
| POST | `/api/sessions/register` | Público |
| POST | `/api/sessions/login` | Público |
| GET | `/api/sessions/current` | Autenticados |
| POST | `/api/sessions/logout` | Público |
| GET | `/api/events` | Público |
| GET | `/api/events/:id` | Público |
| POST | `/api/events` | organizer, admin |
| PUT | `/api/events/:id` | organizer propietario, admin |
| PATCH | `/api/events/:id/status` | organizer propietario, admin |
| GET | `/api/users` | admin |

Las rutas anteriores PATCH /api/events/:id y PATCH /api/events/:id/cancel se reemplazan por PUT /api/events/:id y PATCH /api/events/:id/status.

## Endpoints de autenticación y usuarios

Enviar cuerpos JSON con Content-Type: application/json.

### GET /api/health

Sin body. Respuesta 200:

```json
{"status":"ok","message":"Servidor activo"}
```

### GET /api/sessions

Sin body. Respuesta 200:

```json
{"status":"success","message":"Recurso sessions preparado. Registro disponible."}
```

### POST /api/sessions/register

Body:

```json
{
  "first_name": "Ana",
  "last_name": "Pérez",
  "email": "Ana@Example.com ",
  "password": "Secreta123"
}
```

Respuesta 201:

```json
{
  "status": "success",
  "payload": {
    "id": "ID_USUARIO",
    "first_name": "Ana",
    "last_name": "Pérez",
    "email": "ana@example.com",
    "role": "user"
  }
}
```

Datos inválidos devuelven 400. Email duplicado devuelve 409.

### POST /api/sessions/login

Body:

```json
{
  "email": "ana@example.com",
  "password": "Secreta123"
}
```

Respuesta 200 y cookie currentUser:

```json
{"status":"success","message":"Login correcto"}
```

Credenciales incorrectas devuelven 401 con mensaje genérico:

```json
{"status":"error","message":"Credenciales inválidas"}
```

### GET /api/sessions/current

Sin body. Requiere cookie válida.

Respuesta 200:

```json
{
  "status": "success",
  "payload": {
    "id": "ID_USUARIO",
    "email": "ana@example.com",
    "role": "user"
  }
}
```

### POST /api/sessions/logout

Sin body. Respuesta 200:

```json
{"status":"success","message":"Sesión cerrada"}
```

### GET /api/users

Sin body. Requiere admin.

Respuesta 200:

```json
{
  "status": "success",
  "payload": [
    {
      "id": "ID_USUARIO",
      "first_name": "Ana",
      "last_name": "Pérez",
      "email": "ana@example.com",
      "role": "user"
    }
  ]
}
```

La consulta selecciona campos explícitos y la respuesta excluye password.

## Endpoints de eventos

### POST /api/events

Requiere organizer o admin.

Body:

```json
{
  "title": "Clinica de voley",
  "description": "Tecnica de recepcion y defensa",
  "category": "workshop",
  "date": "2027-06-20T15:00:00-03:00",
  "location": "Club deportivo",
  "capacity": 24,
  "price": 5000
}
```

Usar siempre una fecha futura al ejecutar el ejemplo.

Respuesta 201:

```json
{
  "status": "success",
  "payload": {
    "id": "ID_EVENTO",
    "title": "Clinica de voley",
    "description": "Tecnica de recepcion y defensa",
    "category": "workshop",
    "date": "2027-06-20T18:00:00.000Z",
    "location": "Club deportivo",
    "capacity": 24,
    "price": 5000,
    "organizer": "ID_ORGANIZADOR",
    "status": "draft"
  }
}
```

### GET /api/events/:id

Sin body ni cookie.

Respuesta 200 con el mismo formato status/payload del ejemplo de creación y el estado actual del evento.

Un ID mal formado devuelve 400. Un ID válido sin documento asociado devuelve 404:

```json
{"status":"error","message":"Evento no encontrado"}
```

### PUT /api/events/:id

Requiere propietario organizer o admin.

Enviar todos los campos editables:

```json
{
  "title": "Clinica actualizada",
  "description": "Tecnica de recepcion, defensa y ataque",
  "category": "workshop",
  "date": "2027-06-20T15:00:00-03:00",
  "location": "Club deportivo",
  "capacity": 30,
  "price": 6000
}
```

Respuesta 200 con status success y payload del evento actualizado. Conserva organizer y status.

Un evento cancelled o finished devuelve 400:

```json
{"status":"error","message":"No se puede modificar un evento cancelado o finalizado"}
```

### PATCH /api/events/:id/status

Requiere propietario organizer o admin.

El body debe contener únicamente status.

Publicar:

```json
{"status":"published"}
```

Cancelar:

```json
{"status":"cancelled"}
```

Finalizar:

```json
{"status":"finished"}
```

Respuesta 200 con status success y payload del evento actualizado.

Un estado o transición no permitidos devuelve 400. Los eventos cancelados no se reabren.

### GET /api/events

Sin body ni cookie.

Devuelve un listado paginado. Sin filtro status, incluye todos los estados. El detalle público también permite consultar eventos de cualquier estado.

Este comportamiento se adopta para esta entrega académica. Los borradores no se consideran privados en el contrato actual.

| Parámetro | Comportamiento |
| --- | --- |
| status | Coincidencia con draft, published, cancelled o finished. |
| category | Coincidencia exacta después de trim y lowercase. |
| location | Coincidencia exacta después de trim, sensible a mayúsculas. |
| dateFrom | Límite inferior inclusivo para date. |
| dateTo | Límite superior inclusivo para date. |
| page | Entero positivo. Default 1. |
| limit | Entero entre 1 y 100. Default 10. |
| sort | date, price, title o createdAt. Prefijo - para descendente. Default date. |

Se agrega _id como criterio secundario para un orden estable cuando varios documentos comparten el valor de ordenamiento.

Los parámetros desconocidos, repetidos o con tipos inválidos devuelven 400.

dateFrom no puede ser posterior a dateTo. Se recomienda enviar fechas ISO con zona horaria. Una fecha sin hora representa un instante, no todo el día.

Ejemplo:

```text
GET /api/events?status=published&category=workshop&page=2&limit=5&sort=date
```

Orden descendente:

```text
GET /api/events?status=published&sort=-price&page=1&limit=10
```

Ubicación y rango de fechas:

```text
GET /api/events?location=Club%20deportivo&dateFrom=2027-01-01T00%3A00%3A00Z&dateTo=2027-12-31T23%3A59%3A59.999Z
```

Respuesta 200 sin coincidencias:

```json
{
  "status": "success",
  "data": [],
  "page": 1,
  "limit": 10,
  "total": 0,
  "totalPages": 0
}
```

Con coincidencias, data contiene los objetos de eventos.

total representa todas las coincidencias del filtro. totalPages se calcula como ceil(total / limit).

Una página superior a la última devuelve data vacío, conservando page, limit y los totales reales.

## Pruebas automatizadas

Ejecutar:

```bash
npm test
```

El script utiliza el ejecutor integrado de Node:

```text
node --test --test-concurrency=1 tests/events.test.js
```

No requiere levantar el servidor habitual ni disponer de Atlas.

Las pruebas:

- Crean una instancia temporal de MongoDB con mongodb-memory-server.
- Definen variables de entorno de prueba antes de importar app.js.
- Conectan Mongoose directamente a la instancia temporal.
- No importan server.js ni database.config.js.
- Registran usuarios y preparan roles en la base temporal.
- Ejecutan login mediante HTTP y conservan cookies con agentes de Supertest.
- Limpian los eventos temporales entre pruebas.
- Desconectan Mongoose y detienen MongoDB al terminar.

La primera ejecución puede requerir Internet para descargar el ejecutable de MongoDB.

### Cobertura

La suite contiene 21 pruebas y verifica:

- Middleware authorize con 401, 403 y acceso permitido.
- Rutas privadas sin cookie y JWT inválido.
- Creación rechazada para user.
- Registro público con rol user y respuestas sin password durante la preparación.
- Creación de borrador y asignación del propietario.
- Rechazo de organizer o status en el body.
- Fecha pasada, capacidad cero, precio negativo y campos obligatorios.
- Actualización propia, rechazo de modificación ajena y acceso de admin.
- Cancelación sin eliminación física y bloqueo de cambios.
- Transiciones de estado y publicación de eventos con fecha pasada.
- Estado finished como terminal.
- Filtros combinados y rango de fechas.
- Segunda página con datos y orden descendente por precio.
- Parámetros de consulta inválidos.
- Detalle público, ID inválido y evento inexistente.
- Ruta administrativa por rol, sin password.
- Login, current, logout y rechazo posterior.

Resultado verificado durante el desarrollo: 21 aprobadas y 0 fallidas.

## Flujo manual de punta a punta

### Preparación

1. Ejecutar npm run dev.
2. Registrar una cuenta user, dos cuentas organizer y una cuenta admin.
3. El registro público crea todas como user.
4. Desde un acceso autorizado a MongoDB, asignar los roles de prueba.
5. Iniciar sesión después del cambio de rol.
6. Usar cookies independientes para cada cuenta.

En Postman o Thunder Client, usar sesiones o almacenes de cookies separados. Al alternar cuentas en un mismo cliente, ejecutar el login correspondiente y comprobar el rol mediante current antes de continuar.

En PowerShell se pueden conservar sesiones independientes con SessionVariable y reutilizarlas con WebSession.

### Secuencia

| Paso | Acción | Resultado esperado |
| --- | --- | --- |
| 1 | Crear evento sin cookie | 401. |
| 2 | Login como user e intentar crear | Login 200, creación 403. |
| 3 | Login como organizer A y crear evento válido | 201, draft y propietario A. |
| 4 | Crear con fecha pasada | 400. |
| 5 | Crear con capacity 0 o price negativo | 400. |
| 6 | Consultar el evento por ID sin cookie | 200. |
| 7 | Actualizar datos completos como A mediante PUT | 200. |
| 8 | Publicar como A mediante PATCH de status | 200, published. |
| 9 | Listar con filtros, página y orden | 200 con data y metadatos. |
| 10 | Login como organizer B e intentar modificar evento de A | 403. |
| 11 | Login como admin y modificar evento de A | 200, propietario A conservado. |
| 12 | Consultar users como organizer | 403. |
| 13 | Consultar users como admin | 200, sin contraseñas. |
| 14 | Cancelar como propietario o admin | 200, cancelled. |
| 15 | Intentar editar o publicar el cancelado | 400, incluso como admin. |
| 16 | Filtrar por published | El cancelado no aparece. |
| 17 | Filtrar por cancelled o consultar su ID | El documento sigue disponible. |
| 18 | Consultar ID válido inexistente | 404. |
| 19 | Logout y luego current con la misma sesión | 200 y después 401. |

Ejemplos sin cookie:

```powershell
curl.exe -i http://localhost:8080/api/sessions/current
curl.exe -i http://localhost:8080/api/users
curl.exe -i -X POST -H "Content-Type: application/json" --data "{}" http://localhost:8080/api/events
```

Las tres peticiones deben devolver 401.

Listado público:

```powershell
curl.exe -i "http://localhost:8080/api/events?status=published&category=workshop&page=2&limit=5&sort=date"
```

## Evidencias anteriores

Las capturas se encuentran en img/. Corresponden a las entregas indicadas y pueden mostrar contratos anteriores de eventos.

| Evidencia | Imagen |
| --- | --- |
| Registro sin contraseña | [Ver captura](img/EvidenciaThunderClient.jpg) |
| Persistencia con bcrypt | [Ver captura](img/EvidenciaMongoDb.jpg) |
| Login y cookie | [Ver captura](img/EvidenciaLoginCookie.jpg) |
| Current con sesión | [Ver captura](img/EvidenciaCurrentSesionActiva.jpg) |
| Current después de logout | [Ver captura](img/EvidenciaCurrentSesionCerrada.jpg) |
| Registro con Passport | [Ver captura](img/EvidenciaPassportRegistro.jpg) |
| Login con Passport | [Ver captura](img/EvidenciaPassportLogin.jpg) |
| Current con Passport | [Ver captura](img/EvidenciaPassportCurrentActivo.jpg) |
| Logout con Passport | [Ver captura](img/EvidenciaPassportLogout.jpg) |
| Current sin sesión con Passport | [Ver captura](img/EvidenciaPassportCurrentCerrado.jpg) |
| Creación rechazada para user, preentrega 5 | [Ver captura](img/EvidenciaRolesUser403.jpg) |
| Creación con organizer, preentrega 5 | [Ver captura](img/EvidenciaRolesOrganizer201.jpg) |
| Ruta administrativa rechazada para organizer | [Ver captura](img/EvidenciaRolesOrganizerAdmin403.jpg) |
| Ruta administrativa permitida para admin | [Ver captura](img/EvidenciaRolesAdmin200.jpg) |

## Autor

Juan Manuel da Bouza.