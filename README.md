# ticketing-sync

API REST de venta de entradas con **arquitectura síncrona**: cada petición se procesa y se persiste en PostgreSQL antes de responder.

Forma parte de un Trabajo de Fin de Grado (Grado en Ingeniería Informática, Universidad de La Laguna) que compara empíricamente las arquitecturas síncrona y asíncrona en una plataforma de ingesta y persistencia de datos. Este repositorio contiene la **versión síncrona**, que actúa como línea base de los experimentos.

## Tecnologías

- [Bun](https://bun.com): entorno de ejecución, gestor de paquetes y *test runner*
- [Hono](https://hono.dev): framework HTTP
- [PostgreSQL](https://www.postgresql.org) con [postgres.js](https://github.com/porsager/postgres)
- Docker Compose para la base de datos
- [Swagger UI](https://swagger.io/tools/swagger-ui/) (OpenAPI 3) para el contrato HTTP y [TypeDoc](https://typedoc.org) para la documentación del código

## Requisitos

- [Bun](https://bun.com) 1.4 o superior
- [Docker](https://www.docker.com) con Docker Compose

## Puesta en marcha

### 1. Instalar dependencias

```bash
bun install
```

### 2. Configurar el entorno

Crea dos archivos en la raíz: `.env` (desarrollo) y `.env.test` (tests). Se diferencian en la base de datos y en que la documentación se desactiva en los tests.

**`.env`**

```env
DB_USER=ticketing_user
DB_PASSWORD=<tu_contraseña>
DB_NAME=ticketing
DB_PORT=5432
DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@localhost:${DB_PORT}/${DB_NAME}

PORT=3000
ENABLE_DOCS=true
```

**`.env.test`**

```env
DB_USER=ticketing_user
DB_PASSWORD=<tu_contraseña>
DB_NAME=ticketing_test
DB_PORT=5432
DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@localhost:${DB_PORT}/${DB_NAME}

PORT=3000
ENABLE_DOCS=false
```

| Variable | Descripción |
|---|---|
| `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_PORT` | Credenciales y puerto de PostgreSQL. `DB_PORT` debe ser el puerto que publica el contenedor en tu máquina. |
| `DATABASE_URL` | Cadena de conexión que usa la aplicación. |
| `PORT` | Puerto de la API. |
| `ENABLE_DOCS` | `false` desactiva Swagger UI (útil en tests y en pruebas de carga). Si no se define, la documentación está activa. |

### 3. Iniciar la base de datos

```bash
docker compose up -d
```

Para abrir una consola `psql` dentro del contenedor:

```bash
docker exec -it sync-postgres psql -U ticketing_user -d ticketing
```
Para que las tablas se creen en la base de datos, hay que hacer este comando

```bash
bun db-init-dev
```

### 4. Cargar los datos iniciales

```bash
bun run ingest-dev
```

### 5. Arrancar la API

```bash
bun run src/app.ts
```

La API queda disponible en `http://localhost:3000`.

## API

| Método | Ruta | Descripción | Respuestas |
|---|---|---|---|
| `POST` | `/purchases` | Registra una compra y genera sus tickets | `201`, `400`, `409`, `500` |
| `POST` | `/refunds` | Reembolsa uno o varios tickets de una compra | `201`, `400`, `404`, `409`, `500` |

**Crear una compra**

```bash
curl -X POST http://localhost:3000/purchases \
  -H "Content-Type: application/json" \
  -d '{"userId": 1, "eventId": 1, "quantity": 2, "totalAmount": 100}'
```

**Reembolsar un ticket**

```bash
curl -X POST http://localhost:3000/refunds \
  -H "Content-Type: application/json" \
  -d '{"purchaseId": 1, "amount": 50, "details": [{"ticketId": 1, "refundedAmount": 50}]}'
```

Los errores devuelven siempre `{ "error": "mensaje" }`: `400` para validación, `404` para recursos inexistentes, `409` para conflictos con el estado actual (sin entradas, ticket ya reembolsado) y `500` para fallos inesperados.

Los importes (`totalAmount`, `amount`) se almacenan como `NUMERIC(10,2)` y PostgreSQL los devuelve como cadena (por ejemplo, `"100.00"`).

## Documentación

Hay dos documentaciones independientes:

| Qué documenta | Herramienta | Cómo se obtiene |
|---|---|---|
| Contrato HTTP (endpoints, esquemas, errores) | Swagger UI | Se sirve al arrancar la API |
| Código (clases, métodos, interfaces) | TypeDoc | Se genera con `bun run doc` |

### Contrato de la API (Swagger UI)

La especificación se escribe a mano en [`docs/api/openapi.yaml`](docs/api/openapi.yaml). No hay que generarla: con la API en marcha y `ENABLE_DOCS` distinto de `false`, abre:

| URL | Contenido |
|---|---|
| <http://localhost:3000/api-docs> | Interfaz Swagger UI con **Try it out** |
| <http://localhost:3000/openapi.json> | Especificación en JSON |

Si editas el YAML, reinicia la API: se lee una sola vez al arrancar. Para usar **Try it out** necesitas la base de datos levantada y los datos cargados, porque ejecuta peticiones reales.

### Documentación del código (TypeDoc)

```bash
bun run doc          # genera el sitio HTML en docs/code
```

También puedes abrir `docs/code/index.html` directamente, aunque la búsqueda funciona mejor con el servidor.

## Tests


Los tests usan la base de datos **`ticketing_test`** (configurada en `.env.test`), separada de la de desarrollo, y se niegan a ejecutarse contra cualquier base cuyo nombre no termine en `_test`.
 
### Preparar la base de datos de test (solo la primera vez)
 
1. **Levanta PostgreSQL** si no lo está:
 
```bash
docker compose up -d
```
 
2. **Crea la base de datos de test** dentro del mismo contenedor:
 
```bash
docker exec -it sync-postgres psql -U ticketing_user -d ticketing -c "CREATE DATABASE ticketing_test;"
```
 
Si el usuario no tiene permiso para crear bases de datos, hazlo con el superusuario (normalmente `postgres`) y concede la propiedad:
 
```bash
docker exec -it sync-postgres psql -U postgres -c "CREATE DATABASE ticketing_test;"
```
 
3. **Crea las tablas y carga los datos de test:**
 
```bash
bun run db-init-test
bun run ingest-test
```
 
Este comando debe leer `.env.test` y no `.env`, o inicializaría la base equivocada. Define el script así en `package.json`:
 
```json
"ingest-test": "bun --env-file=.env.test run <ruta-del-script-de-ingest>"
```
 
Sustituye `<ruta-del-script-de-ingest>` por la del script que usa `ingest`.
 
### Ejecutar los tests

```bash
bun test
```

| Capa | Tipo | Ubicación |
|---|---|---|
| Repositorios | Integración con PostgreSQL (transacciones y concurrencia) | `test/repositories` |
| Servicios | Unitarios con repositorio simulado | `test/services` |
| Controllers | Unitarios con servicio simulado | `test/controllers` |
| Rutas | Integración HTTP, incluido el flujo compra → reembolso | `test/routes` |
| Contrato | Valida las respuestas reales contra `docs/api/openapi.yaml` | `test/contract` |

El test de contrato evita que la documentación se desincronice del código: si cambia el formato de una respuesta y no se actualiza el YAML, falla.

Para ejecutar solo una capa: `bun test test/repositories`.

## Comandos

| Comando | Descripción |
|---|---|
| `bun run src/index.ts` | Arranca la API |
| `bun run ingest` | Inicializa las tablas con datos |
| `bun test` | Ejecuta todos los tests |
| `bun check` | Comprobación de tipos |
| `bun fmt` | Formatea el código |
| `bun run doc` | Genera la documentación del código en `docs/code` |
| `bun run doc:serve` | Sirve la documentación del código |

## Estructura del proyecto

```text
src/
├── controllers/    Validación de forma y respuestas HTTP
├── services/       Lógica de negocio y validaciones
├── repositories/   Acceso a PostgreSQL y transacciones
├── models/         Interfaces y tipos del dominio
├── errors/         DomainError y gestión de errores HTTP
├── db/             Conexión a la base de datos
└── app.ts          Rutas y documentación de la aplicación
test/
├── controllers/
├── services/
├── repositories/
├── routes/
├── contract/
└── helpers/        Utilidades compartidas (datos de prueba y limpieza)
docs/
├── api/            Especificación OpenAPI (escrita a mano)
└── code/           Documentación del código (generada por TypeDoc)
```

## Decisiones de diseño

- **Transacciones:** la compra y el reembolso son operaciones atómicas. Si falla un paso, se revierte todo.
- **Control de aforo:** el `UPDATE ... WHERE available_tickets >= N` es atómico, por lo que dos compras simultáneas no pueden vender de más.
- **Reembolsos concurrentes:** se bloquea la compra con `SELECT ... FOR UPDATE` y solo se reembolsan tickets de esa compra en estado `VALID`. Así no se reembolsa dos veces el mismo ticket y el estado final de la compra es siempre correcto.
- **`DomainError`:** distingue los errores de negocio (4xx) de los fallos del sistema (5xx), lo que permite medir con fiabilidad la tasa de errores en los experimentos.
- **Documentación desactivable:** `ENABLE_DOCS=false` evita que Swagger UI consuma recursos durante las pruebas de carga.
