# CompuMundo CEDIS · MVP

Sistema de biblioteca del CEDIS.

**En producción:** aplicación en <https://compu-mundo.vercel.app> · API en <https://compumundo-api.onrender.com> ([Swagger](https://compumundo-api.onrender.com/api/docs), [health](https://compumundo-api.onrender.com/health)). La API usa el plan gratuito de Render y se duerme tras 15 min sin uso: la primera carga puede tardar alrededor de un minuto.

Monorepo con:

| Carpeta                 | Stack                                                            | Despliegue    |
| ----------------------- | ---------------------------------------------------------------- | ------------- |
| [`backend/`](backend)   | NestJS 11 · TypeScript estricto · TypeORM · PostgreSQL 16 · Jest | Render + Neon |
| [`frontend/`](frontend) | React 19 · Vite · React Router · Vitest                          | Vercel        |

**Release 1.0** (Sprints 1 a 4): plataforma (T-001), autenticación con roles y Google (HU-001, HU-022), cuentas del personal (HU-021), catálogo (HU-002), lectores con DNI protegido (HU-003, HU-007, HU-009, HU-011), préstamos, devoluciones y morosidad (HU-004, HU-005, HU-008) y reporte de morosidad en Excel y PDF (HU-006). Los supuestos adoptados están en [`docs/decisiones.md`](docs/decisiones.md).

## Requisitos

- Node.js 24 con npm 11 (ver `.nvmrc`). Con Node 22 / npm 10 `npm ci` falla porque los lockfiles están generados con npm 11.
- Docker Desktop (para PostgreSQL local) o un PostgreSQL 16 propio

## Arranque rápido

```bash
# 1. Base de datos local (queda en el puerto 5433)
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env        # ajustar si hace falta
npm install
npm run migration:run
npm run seed                # crea el Administrador inicial (ADMIN_USERNAME / ADMIN_PASSWORD)
npm run start:dev           # http://localhost:3000

# 3. Frontend (otra terminal)
cd frontend
cp .env.example .env
npm install
npm run dev                 # http://localhost:5173
```

Comprobaciones:

- `GET http://localhost:3000/health` → 200 con `database: up`
- Swagger UI: http://localhost:3000/api/docs · especificación JSON: http://localhost:3000/api/docs-json
- El frontend muestra «API: conectada».

## Comandos

### Backend (`cd backend`)

| Comando                                                              | Qué hace                                                                                                                             |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run start:dev`                                                  | API con recarga en caliente                                                                                                          |
| `npm run build`                                                      | Compila a `dist/`                                                                                                                    |
| `npm run lint` / `npm run lint:ci`                                   | ESLint (con `--fix` / sin warnings permitidos, como en CI)                                                                           |
| `npm run format` / `npm run format:check`                            | Prettier                                                                                                                             |
| `npm test`                                                           | Pruebas unitarias                                                                                                                    |
| `npm run test:cov`                                                   | Unitarias con cobertura; falla bajo 75 % global u 85 % en el código crítico (`auth`, `prestamos`, `reportes`, `lectores/validacion`) |
| `npm run test:e2e`                                                   | Pruebas e2e (necesitan PostgreSQL arriba; usan la BD `compumundo_test`, que se crea sola)                                            |
| `npm run migration:generate -- src/database/migrations/NombreCambio` | Genera una migración a partir de las entidades                                                                                       |
| `npm run migration:create -- src/database/migrations/NombreCambio`   | Crea una migración vacía                                                                                                             |
| `npm run migration:run` / `npm run migration:revert`                 | Aplica / revierte la última migración                                                                                                |
| `npm run seed`                                                       | Crea el Administrador inicial si no existe (idempotente)                                                                             |
| `DEMO_PASSWORD=… npm run seed:demo`                                  | Datos de demostración de los semestres 2026-A y 2026-B (EPIS); solo en una base sin obras                                            |
| `CONFIRMAR_BORRADO=<base> npm run datos:limpiar`                     | Vacía catálogo, lectores y préstamos y conserva las cuentas del personal (irreversible: haga antes un respaldo)                      |

### Frontend (`cd frontend`)

| Comando         | Qué hace                        |
| --------------- | ------------------------------- |
| `npm run dev`   | Servidor de desarrollo de Vite  |
| `npm run build` | Typecheck + build de producción |
| `npm run lint`  | ESLint                          |
| `npm test`      | Vitest                          |

## Estructura del backend

```
backend/src/
├── auth/          HU-001 · login, JWT, refresh, guards RBAC
├── catalogo/      HU-002 · obras, ejemplares, generador de códigos
├── lectores/      HU-003
├── prestamos/     HU-004 / HU-005
├── reportes/
├── usuarios/      entidad Usuario, roles y seed del Administrador (ST-06)
├── common/        filtro global de errores, ValidationPipe, DTOs base (paginación)
├── config/        validación de variables de entorno (Joi)
├── database/      configuración TypeORM, DataSource del CLI y migraciones
├── health/        GET /health (ping a PostgreSQL)
├── app.module.ts
├── setup-app.ts   CORS + Swagger (compartido con las pruebas e2e)
└── main.ts
```

Convenciones del backend:

- Cada dominio es un módulo Nest con su carpeta: `entities/`, `dto/`, `*.service.ts`, `*.controller.ts` y sus `*.spec.ts` al lado.
- El esquema solo cambia con **migraciones** (`synchronize` está desactivado). Toda migración debe tener un `down` que la revierta.
- Los errores siguen siempre la forma `{ statusCode, error, message, errors?, path, timestamp }`. Los errores de validación devuelven `errors` agrupados por campo, p. ej. `{ "cantidad": ["cantidad must be a positive number"] }`.
- Las bajas son lógicas (columna `activo`, RNF-07).

### Convención de Swagger

Todo endpoint nuevo lleva:

- `@ApiTags('<módulo>')` en el controller (y su `addTag` en `setup-app.ts`),
- `@ApiOperation({ summary })` con una descripción corta,
- `@ApiResponse` / `@ApiOkResponse`… para cada código que puede devolver (200/201, 400, 401, 403, 404),
- `@ApiBearerAuth()` si requiere sesión.

Los DTOs usan `@ApiProperty` para que el esquema aparezca en `/api/docs`.

## Flujo de trabajo

### Ramas

- `main` está protegida: solo entra código por PR con **1 aprobación** y **CI en verde**. No se hace push directo.
- Una rama por tarjeta, creada desde `main`:
  - `feat/ST-07-login-jwt`
  - `fix/ST-13-validacion-cantidad`
  - `chore/ST-03-ci`, `docs/…`, `test/…`

### Commits

[Conventional Commits](https://www.conventionalcommits.org/es/) en español, con la tarjeta entre paréntesis:

```
feat(auth): endpoint POST /auth/login con JWT (ST-07)
fix(catalogo): rechazar cantidad no entera (ST-13)
test(auth): escenario HU-001 n.° 3 rol incorrecto 403 (ST-11)
chore(ci): umbral de cobertura en auth (ST-03)
```

Tipos: `feat`, `fix`, `test`, `docs`, `refactor`, `chore`, `ci`.

### Pull requests

- Se abren contra `main` usando la plantilla (`.github/pull_request_template.md`), que incluye el checklist del Definition of Done.
- El revisor es el indicado en la ST.
- Los nombres de las pruebas incluyen el identificador del escenario (p. ej. `HU-001 #2 credenciales incorrectas → 401`).

## Integración continua

`.github/workflows/ci.yml` corre en cada PR y en cada push a `main`:

- **Backend**: `npm ci` con caché → build → Prettier → ESLint → pruebas unitarias con cobertura → migraciones → e2e contra un PostgreSQL de servicio. El reporte de cobertura queda como artefacto `coverage-backend` y como resumen del job.
- **Frontend**: `npm ci` → Prettier → ESLint → Vitest → build.

Umbrales de cobertura: 75 % global (Jest); 85 % en `src/auth`, `src/prestamos`, `src/reportes` y `src/lectores/validacion`, y 70 % en el resto de módulos (`backend/scripts/check-coverage.mjs`). Para endurecer otra carpeta, agregarla en `THRESHOLDS` de ese script.

### Proteger `main` (una sola vez, tras crear el repo en GitHub)

En GitHub: _Settings → Branches → Add rule_ para `main` con «Require a pull request» (1 aprobación), «Require status checks» (los dos jobs de CI) e «Include administrators». O con el CLI de GitHub:

```bash
./scripts/proteger-main.sh <owner>/<repo>
```

## Despliegue

Todo en planes gratuitos (CR-006): **Neon** (PostgreSQL), **Render** (API) y **Vercel** (frontend). Railway quedó descartado porque su plan gratuito solo da 1 USD de crédito al mes.

### Base de datos en Neon

1. Crear un proyecto en Neon (región cercana, p. ej. São Paulo) con la base `compumundo`.
2. Copiar la cadena de conexión **directa** (sin `-pooler` en el host): las migraciones necesitan una conexión directa.

### API en Render

1. _New → Blueprint_ y elegir este repositorio: Render lee [`render.yaml`](render.yaml) (servicio `compumundo-api`, plan free, carpeta `backend`, Node 24, healthcheck en `/health`, despliegue automático desde `main` solo si el CI pasa).
2. Completar las variables que pide el Blueprint:

   | Variable                            | Valor                                                                                                     |
   | ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
   | `DATABASE_URL`                      | cadena de conexión directa de Neon                                                                        |
   | `CORS_ORIGIN`                       | URL del frontend en Vercel (`https://compu-mundo.vercel.app`); se toleran la `/` final y una ruta copiada |
   | `ADMIN_USERNAME` / `ADMIN_PASSWORD` | credenciales del Administrador inicial (seed)                                                             |

   `JWT_SECRET` lo genera Render; `NODE_ENV=production` y `DATABASE_SSL=true` vienen en el Blueprint. No definir vacías las variables de Google. `TRUST_PROXY_HOPS=2` indica los dos proxies que Render pone delante (Cloudflare y su balanceador); sin él, el límite de intentos de login no distingue a los clientes.

3. Las migraciones y el seed (idempotentes) se ejecutan al arrancar, porque el plan free no tiene _pre-deploy_.

**Plan free:** la API se duerme tras 15 min sin tráfico y despertar tarda alrededor de 1 minuto; abrirla unos minutos antes de una demo. El cron de vencidos no corre mientras duerme, pero los vencidos se marcan al arrancar y antes de cada consulta (RN-06b).
**Rollback:** _Events → Rollback_ sobre el último despliegue sano. Si el despliegue fallido aplicó una migración, revertirla antes con `npm run migration:revert` usando la `DATABASE_URL` de Neon.

### Frontend en Vercel

1. Importar el repositorio con **Root Directory** = `frontend` (Vercel detecta Vite).
2. Variable `VITE_API_URL` = URL pública de la API en Render (se fija al compilar: si cambia, _Redeploy_).
3. `frontend/vercel.json` reescribe todas las rutas a `index.html` para que funcione React Router.

## Carga masiva y respaldos (ADR-021)

- **Catálogo → Importar desde archivo:** el Bibliotecario descarga la plantilla (Excel o CSV), la llena y la sube. Una vista previa muestra fila por fila qué se crea, qué obras ya existen (solo se les suman ejemplares) y qué filas tienen errores; nada se guarda hasta confirmar. Al terminar se imprimen las etiquetas con los códigos.
- **Exportaciones a Excel:** catálogo con hoja de inventario (Bibliotecario) e historial de préstamos con los filtros aplicados (ambos roles).
- **Respaldos:** volcado diario cifrado de la base con GitHub Actions y respaldo completo en Excel para el Administrador. Configuración y restauración en [`docs/respaldos.md`](docs/respaldos.md).

## Release 1.1 · biblioteca universitaria (ADR-022)

- **Lectores → Importar nómina:** la lista de matriculados del semestre en Excel o CSV, con vista previa; los ya registrados se omiten y los menores siguen exigiendo apoderado (RN-09). Los lectores tienen código universitario (CUI) y escuela, y se verifican con el DNI o el carné.
- **Renovación (RN-10):** desde Devolución, un préstamo vigente se extiende una vez 3 días hábiles más.
- **Contingencia sin internet (R-07):** planilla imprimible y registro diferido con la fecha real hasta 7 días atrás. Procedimiento en [`docs/contingencia.md`](docs/contingencia.md).
- **Indicadores:** tablero por periodo (préstamos por mes, tasa de devoluciones tardías, obras y categorías más pedidas, uso de la colección, lectores más activos) exportable a Excel.

## Catálogo público (ADR-023)

En **`/consulta`** cualquier estudiante busca un libro y ve si está disponible, sin iniciar sesión. Solo muestra datos del libro y conteos de ejemplares; nunca códigos ni datos de lectores. Límite: 120 consultas por minuto e IP.

## Matriz de permisos (ST-08)

Toda ruta exige access token salvo las marcadas con `@Public()`. Sin token o con token vencido → **401**; con un rol no permitido → **403**.

| Módulo / endpoints                                                                                                                                                                                     | Público | Administrador | Bibliotecario |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | ------------- | ------------- |
| `GET /health`, `/api/docs`                                                                                                                                                                             | ✔       | ✔             | ✔             |
| Catálogo público: `GET /publico/catalogo`, `/publico/catalogo/categorias` (ADR-023; máx. 120 consultas por minuto e IP)                                                                                | ✔       | ✔             | ✔             |
| Auth: `POST /auth/login`, `/auth/google`, `/auth/refresh`, `/auth/logout` (login y Google: máx. 10 intentos por minuto e IP)                                                                           | ✔       | ✔             | ✔             |
| Auth: `GET /auth/me`                                                                                                                                                                                   | ✘       | ✔             | ✔             |
| Usuarios y roles: `GET /usuarios`, `POST /usuarios`, `PATCH /usuarios/:id` (HU-021)                                                                                                                    | ✘       | ✔             | ✘             |
| Catálogo: `POST /obras`, `GET /obras`, `GET /obras/:id`, `POST /obras/:id/ejemplares` (HU-002)                                                                                                         | ✘       | ✘             | ✔             |
| Catálogo: `GET /ejemplares/:codigo` (consulta de un ejemplar al prestar)                                                                                                                               | ✘       | ✔             | ✔             |
| Lectores: `POST /lectores` (HU-003), `PATCH /lectores/:id` (HU-011)                                                                                                                                    | ✘       | ✘             | ✔             |
| Lectores: `GET /lectores` (HU-009), `POST /lectores/verificacion` (DNI completo, RNF-02)                                                                                                               | ✘       | ✔             | ✔             |
| Préstamos: `POST /prestamos` (HU-004), `GET /prestamos/activo`, `PATCH /prestamos/:id/devolucion` (HU-005)                                                                                             | ✘       | ✘             | ✔             |
| Préstamos: `GET /prestamos` (consulta y filtros, HU-008)                                                                                                                                               | ✘       | ✔             | ✔             |
| Préstamos: `POST /lectores/:id/desbloqueo` (RN-02), `POST /prestamos/vencidos/marcar` (marcado manual)                                                                                                 | ✘       | ✔             | ✘             |
| Reportes: `GET /reportes/morosidad`, `/reportes/morosidad.xlsx`, `/reportes/morosidad.pdf` (HU-006)                                                                                                    | ✘       | ✔             | ✔             |
| Catálogo: `GET /obras/categorias`, `PATCH /obras/:id`, `PATCH /obras/:id/ejemplares/:ejemplarId/baja`                                                                                                  | ✘       | ✘             | ✔             |
| Carga masiva: `GET /catalogo/importacion/plantilla.xlsx` y `.csv`, `POST /catalogo/importacion/vista-previa`, `POST /catalogo/importacion`, `GET /catalogo/exportacion.xlsx` (ADR-021)                 | ✘       | ✘             | ✔             |
| Préstamos: `GET /prestamos/exportacion.xlsx` (historial filtrado)                                                                                                                                      | ✘       | ✔             | ✔             |
| Respaldos: `GET /respaldos/completo.xlsx` (ADR-021)                                                                                                                                                    | ✘       | ✔             | ✘             |
| Lectores: `GET /lectores/escuelas`; Reportes: `GET /reportes/indicadores`, `/reportes/indicadores.xlsx` (ADR-022)                                                                                      | ✘       | ✔             | ✔             |
| Lectores: `GET /lectores/importacion/plantilla.xlsx` y `.csv`, `POST /lectores/importacion/vista-previa`, `POST /lectores/importacion`; Préstamos: `PATCH /prestamos/:id/renovacion` (RN-10) (ADR-022) | ✘       | ✘             | ✔             |

La suite `test/rbac.e2e-spec.ts` y las suites de cada módulo verifican estos permisos (401 sin token, 403 con un rol no permitido).

El catálogo es solo del Bibliotecario según el supuesto de [`docs/decisiones.md`](docs/decisiones.md).

Cómo restringir una ruta:

```ts
@Roles(Rol.BIBLIOTECARIO)     // en el controller o en un método; el del método tiene prioridad
@Controller('obras')
export class ObrasController {}

@Public()                     // ruta sin access token
@Post('login')
login() {}
```
