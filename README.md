# Eventos Deportivos API

API REST para una plataforma de eventos deportivos e inscripciones, desarrollada durante el curso Desarrollo Avanzado de Backend II.

La temática contempla torneos, encuentros y clínicas deportivas.

La preentrega 5 incorpora autorización por roles, persistencia de eventos y control de propiedad. También migra las estrategias de registro y login a passport-local.

## Tecnologías

- Node.js 22 o superior.
- Express y módulos ESM.
- MongoDB y Mongoose.
- Passport, passport-local y passport-jwt.
- bcrypt.
- jsonwebtoken.
- cookie-parser.
- dotenv.

## Instalación

```bash
git clone https://github.com/dabouzajm-lang/eventos-deportivos-api.git
cd eventos-deportivos-api
npm ci
```

## Configuración

Crear un archivo `.env` a partir de `.env.example`.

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
| `PORT` | Puerto HTTP. Por defecto, 8080. Debe ser un entero entre 1 y 65535. |
| `NODE_ENV` | Entorno. En producción activa el atributo Secure de la cookie y requiere HTTPS. |
| `MONGO_URL` | Cadena de conexión a MongoDB. Obligatoria. |
| `JWT_SECRET` | Secreto privado y aleatorio de al menos 32 bytes. Reemplazar el valor de ejemplo. |
| `JWT_EXPIRES_IN` | Duración del JWT, por ejemplo `1h` o `30m`. Por defecto, `1h`. |

Generación de un secreto aleatorio:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Guardar el resultado únicamente en `.env`.

La aplicación valida la presencia y longitud mínima de JWT_SECRET al iniciar. La longitud mínima debe acompañarse de un valor aleatorio.

`.gitignore` excluye `.env`, `node_modules` y logs.

### MongoDB

Para Atlas, configurar la cadena del clúster, un usuario de base de datos y el acceso de red para la IP de la aplicación.

La URL local requiere MongoDB ejecutándose en el puerto 27017.

La aplicación selecciona la base `eventos_deportivos` mediante `dbName` en `src/config/database.config.js`.

Las colecciones utilizadas son `users` y `events`.

## Ejecución

Desarrollo:

```bash
npm run dev
```

Sin reinicio automático:

```bash
npm start
```

La conexión con MongoDB se establece antes de levantar el servidor HTTP.

URL predeterminada:

```text
http://localhost:8080
```

## Arquitectura

| Ubicación | Responsabilidad |
| --- | --- |
| `src/app.js` | Configuración de Express, cookies, Passport y routers. |
| `src/server.js` | Conexión a MongoDB y arranque del servidor. |
| `src/config/` | Entorno, base de datos y estrategias de Passport. |
| `src/routes/` | Endpoints y aplicación de middlewares. |
| `src/controllers/` | Respuestas HTTP, generación de JWT y cookie de login. |
| `src/services/` | Validaciones, operaciones y control de propiedad de eventos. |
| `src/repositories/` | Operaciones de acceso a usuarios y eventos. |
| `src/dao/` | Consultas con Mongoose. |
| `src/models/` | Modelos User y Event. |
| `src/middlewares/` | Autenticación y autorización reutilizables. |
| `src/utils/` | Helpers de bcrypt, JWT y errores de aplicación. |

Las operaciones de eventos y usuarios recorren controller → service → repository → DAO → modelo.

En registro y login, Passport ejecuta el servicio correspondiente antes de entregar el usuario al controlador.

## Autenticación con Passport

Las estrategias se centralizan en `src/config/passport.config.js`.

| Estrategia | Implementación | Responsabilidad |
| --- | --- | --- |
| `register` | LocalStrategy de passport-local | Ejecuta el registro con validación, normalización, hash y control de duplicados. |
| `login` | LocalStrategy de passport-local | Valida email y contraseña mediante bcrypt. |
| `current` | passport-jwt | Extrae y verifica el JWT de la cookie currentUser. |

Registro y login usan `email` como `usernameField`.

La estrategia de registro utiliza `passReqToCallback` para acceder también al nombre y apellido.

Las estrategias delegan en servicios para conservar la separación de responsabilidades.

La autenticación usa `session: false`. El usuario autenticado se asigna a `req.user`.

El controlador de login genera el JWT. Las estrategias no generan tokens.

La configuración permite agregar estrategias para Google o GitHub sin modificar app.js. Esos proveedores todavía no están implementados.

## Modelos

### User

| Campo | Características |
| --- | --- |
| `first_name` | Texto obligatorio. |
| `last_name` | Texto obligatorio. |
| `email` | Obligatorio, normalizado e indexado como único. |
| `password` | Hash bcrypt, excluido por defecto de las consultas. |
| `role` | Enum `user`, `organizer`, `admin`. Default `user`. |

El registro público siempre asigna `user`, aunque el body incluya otro rol.

El email se normaliza con trim y lowercase.

La contraseña requiere al menos ocho caracteres sin contar espacios exteriores y un máximo de 72 bytes en UTF-8.

El control de duplicados incluye consulta previa y tratamiento del error de índice único de MongoDB.

### Event

| Campo | Características |
| --- | --- |
| `title` | Obligatorio, hasta 150 caracteres. |
| `description` | Opcional, hasta 2000 caracteres. |
| `date` | Fecha obligatoria. |
| `location` | Obligatorio, hasta 200 caracteres. |
| `capacity` | Entero obligatorio mayor que cero. |
| `organizer` | Referencia a User, obligatoria e inmutable. |
| `status` | `published` o `cancelled`. Default `published`. |

Los eventos incluyen timestamps.

El propietario se obtiene del usuario autenticado. El body no puede asignarlo ni modificarlo.

La creación establece el estado `published`. La cancelación cambia el estado a `cancelled` y conserva el documento.

## Roles y matriz de permisos

| Acción | user | organizer | admin |
| --- | --- | --- | --- |
| Consultar eventos publicados | Sí | Sí | Sí |
| Crear eventos | No | Sí | Sí |
| Modificar o cancelar eventos propios | No | Sí | Sí |
| Modificar o cancelar eventos ajenos | No | No | Sí |
| Consultar todos los usuarios | No | No | Sí |
| Consultar su sesión actual | Sí | Sí | Sí |

La consulta de eventos publicados también es pública y no requiere iniciar sesión.

### Autenticación y autorización

`src/middlewares/auth.middleware.js` ejecuta Passport, verifica la sesión y asigna `req.user`.

`src/middlewares/authorize.middleware.js` recibe los roles permitidos y los compara con `req.user.role`.

En las rutas privadas se ejecuta primero autenticación y después autorización.

Ejemplo:

```js
authenticate('current'),
authorize('organizer', 'admin')
```

El middleware controla el acceso por rol. Para modificar o cancelar eventos, el servicio agrega la validación de propiedad consultando el evento persistido.

### Diferencia entre 401 y 403

**401 Unauthorized** indica que falta una sesión válida, por ejemplo porque no hay cookie o el JWT es inválido o venció.

```json
{
  "status": "error",
  "message": "No autenticado"
}
```

**403 Forbidden** indica que el usuario está autenticado, pero su rol no permite la acción.

```json
{
  "status": "error",
  "message": "No tenés permisos para realizar esta acción"
}
```

Un organizador que intenta modificar o cancelar un evento ajeno recibe 403:

```json
{
  "status": "error",
  "message": "No tenés permisos para modificar este evento"
}
```

Estos casos no se responden como errores internos 500.

## JWT y cookie

El JWT incluye `id`, `email` y `role`, además de las marcas temporales de emisión y vencimiento.

La cookie currentUser utiliza:

- HttpOnly.
- SameSite=Lax.
- Path=/.
- Secure únicamente en producción.
- maxAge calculado según el vencimiento del JWT.

La contraseña no se incluye en respuestas ni tokens.

El rol utilizado es el incluido en el JWT al iniciar sesión. Después de cambiar un rol en MongoDB, se debe repetir el login para obtener un token actualizado. Los tokens anteriores conservan su rol hasta vencer.

Logout elimina la cookie del cliente. No se implementa una lista de revocación de tokens.

## Rutas

| Método | Ruta | Acceso | Descripción |
| --- | --- | --- | --- |
| GET | `/api/health` | Público | Estado del servidor. |
| GET | `/api/sessions` | Público | Estado del recurso sessions. |
| POST | `/api/sessions/register` | Público | Registro con rol user. |
| POST | `/api/sessions/login` | Público | Login y cookie. |
| GET | `/api/sessions/current` | Autenticados | Datos de la sesión. |
| POST | `/api/sessions/logout` | Público | Elimina la cookie. |
| GET | `/api/events` | Público | Lista eventos publicados. |
| POST | `/api/events` | organizer, admin | Crea un evento. |
| PATCH | `/api/events/:id` | organizer propietario, admin | Modifica un evento. |
| PATCH | `/api/events/:id/cancel` | organizer propietario, admin | Cancela un evento. |
| GET | `/api/users` | admin | Lista usuarios sin contraseña. |

## Ejemplos de peticiones y respuestas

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

Datos inválidos devuelven 400 con el mensaje correspondiente. Ejemplo:

```json
{"status":"error","message":"Faltan campos obligatorios"}
```

Email duplicado devuelve 409:

```json
{"status":"error","message":"El email ya está registrado"}
```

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

Credenciales incorrectas devuelven 401 con el mismo mensaje para email inexistente y contraseña incorrecta:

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

Sin sesión válida devuelve 401.

### POST /api/sessions/logout

Sin body. Respuesta 200:

```json
{"status":"success","message":"Sesión cerrada"}
```

### GET /api/events

Sin body. Consulta MongoDB y devuelve únicamente eventos publicados.

Respuesta 200 cuando no hay eventos publicados:

```json
{"status":"success","payload":[]}
```

Si existen, payload contiene objetos con los campos del ejemplo de creación.

### POST /api/events

Requiere cookie de organizer o admin.

Body:

```json
{
  "title": "Torneo de voley",
  "description": "Encuentro deportivo",
  "date": "2027-02-20T15:00:00-03:00",
  "location": "Club deportivo",
  "capacity": 24
}
```

Respuesta 201:

```json
{
  "status": "success",
  "payload": {
    "id": "ID_EVENTO",
    "title": "Torneo de voley",
    "description": "Encuentro deportivo",
    "date": "2027-02-20T18:00:00.000Z",
    "location": "Club deportivo",
    "capacity": 24,
    "organizer": "ID_USUARIO_AUTENTICADO",
    "status": "published"
  }
}
```

Sin sesión devuelve 401. Con rol user devuelve 403.

### PATCH /api/events/:id

Reemplazar :id por el ID del evento.

Requiere cookie de organizer propietario o admin.

Permite actualizar title, description, date, location y capacity.

Body de ejemplo:

```json
{
  "title": "Torneo actualizado"
}
```

Respuesta 200 con el evento actualizado:

```json
{
  "status": "success",
  "payload": {
    "id": "ID_EVENTO",
    "title": "Torneo actualizado",
    "description": "Encuentro deportivo",
    "date": "2027-02-20T18:00:00.000Z",
    "location": "Club deportivo",
    "capacity": 24,
    "organizer": "ID_PROPIETARIO",
    "status": "published"
  }
}
```

Editar un evento cancelado mantiene su estado cancelled.

### PATCH /api/events/:id/cancel

Sin body. Requiere cookie de organizer propietario o admin.

Respuesta 200:

```json
{
  "status": "success",
  "payload": {
    "id": "ID_EVENTO",
    "title": "Torneo actualizado",
    "description": "Encuentro deportivo",
    "date": "2027-02-20T18:00:00.000Z",
    "location": "Club deportivo",
    "capacity": 24,
    "organizer": "ID_PROPIETARIO",
    "status": "cancelled"
  }
}
```

El evento cancelado deja de aparecer en GET /api/events.

Las operaciones por ID devuelven 400 para un ID inválido y 404 cuando el evento no existe, después de superar la autenticación y autorización por rol.

### GET /api/users

Sin body. Requiere cookie de admin.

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

La consulta selecciona campos explícitos y el servicio construye la respuesta sin password.

Sin sesión devuelve 401. Con organizer o user devuelve 403.

## Preparación de cuentas para pruebas

1. Registrar cuentas mediante el endpoint público.
2. Desde un acceso autorizado a MongoDB, asignar organizer a dos cuentas y admin a otra.
3. Mantener al menos una cuenta con rol user.
4. Iniciar sesión después de guardar los roles.
5. Conservar una cookie independiente por cuenta para evitar mezclar las sesiones.

La modificación manual de roles se utiliza para preparar las pruebas. No existe un endpoint público que permita elegir o cambiar el rol.

## Pruebas manuales

Mantener el servidor activo en una terminal y ejecutar peticiones desde otra terminal, Thunder Client o Postman.

| Caso | Resultado esperado |
| --- | --- |
| Registro con email nuevo | 201, email normalizado y sin contraseña. |
| Registro enviando admin u organizer | Usuario creado con rol user. |
| Registro con campos faltantes | 400. |
| Registro con email duplicado | 409. |
| Login correcto | 200 y cookie currentUser. |
| Login incorrecto o sin credenciales | 401, Credenciales inválidas. |
| Current con cookie válida | 200. |
| Current sin cookie o con token inválido | 401. |
| Logout y luego current | 200 y después 401. |
| Crear evento sin cookie | 401. |
| Crear evento con user | 403. |
| Crear evento con organizer o admin | 201. |
| Modificar evento propio como organizer | 200. |
| Modificar evento ajeno como organizer | 403. |
| Modificar evento ajeno como admin | 200. |
| Consultar usuarios sin cookie | 401. |
| Consultar usuarios con organizer | 403. |
| Consultar usuarios con admin | 200, sin contraseñas. |
| Cancelar evento propio | 200, estado cancelled. |
| Consultar publicados después de cancelar | El evento cancelado no aparece. |

Ejemplos desde PowerShell sin cookie:

```powershell
curl.exe -i http://localhost:8080/api/sessions/current
curl.exe -i http://localhost:8080/api/users
curl.exe -i -X POST -H "Content-Type: application/json" --data "{}" http://localhost:8080/api/events
```

Las tres peticiones deben devolver 401.

Token mal formado:

```powershell
curl.exe -i -H "Cookie: currentUser=token-invalido" http://localhost:8080/api/sessions/current
```

Debe devolver 401.

## Evidencias de entregas anteriores

Las capturas se encuentran en img/. Documentan pruebas realizadas en etapas anteriores.

| Evidencia | Imagen |
| --- | --- |
| Registro sin contraseña en respuesta | [Ver captura](img/EvidenciaThunderClient.jpg) |
| Persistencia con bcrypt | [Ver captura](img/EvidenciaMongoDb.jpg) |
| Login y cookie | [Ver captura](img/EvidenciaLoginCookie.jpg) |
| Current con sesión | [Ver captura](img/EvidenciaCurrentSesionActiva.jpg) |
| Current después de logout | [Ver captura](img/EvidenciaCurrentSesionCerrada.jpg) |
| Registro con Passport | [Ver captura](img/EvidenciaPassportRegistro.jpg) |
| Login con Passport | [Ver captura](img/EvidenciaPassportLogin.jpg) |
| Current con Passport | [Ver captura](img/EvidenciaPassportCurrentActivo.jpg) |
| Logout con Passport | [Ver captura](img/EvidenciaPassportLogout.jpg) |
| Current sin sesión con Passport | [Ver captura](img/EvidenciaPassportCurrentCerrado.jpg) |

## Evidencias de la preentrega 5

### Creación de eventos con rol user

Usuario autenticado con rol user intentando crear un evento. Respuesta 403.

![Creación rechazada para user](img/EvidenciaRolesUser403.jpg)

### Creación de eventos con rol organizer

Usuario autenticado con rol organizer creando un evento. Respuesta 201.

![Evento creado por organizer](img/EvidenciaRolesOrganizer201.jpg)

### Ruta administrativa con organizer

Consulta de GET /api/users con rol organizer. Respuesta 403.

![Acceso administrativo rechazado](img/EvidenciaRolesOrganizerAdmin403.jpg)

### Ruta administrativa con admin

Consulta de GET /api/users con rol admin. Respuesta 200 y datos sin contraseña.

![Acceso administrativo permitido](img/EvidenciaRolesAdmin200.jpg)

## Autor

Juan Manuel da Bouza.