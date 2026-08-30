# Herlles Support Backend

Backend FastAPI para Herlles Support. Esta fase mantiene el sistema preparado para React, pero todavia no conecta el frontend. No incluye machine learning, adjuntos, uploads, n8n, correo, WhatsApp ni integraciones externas.

## Arquitectura

```text
HTTP Request
Router
Service
Repository
SQLAlchemy + psycopg
PostgreSQL
```

Los routers atienden HTTP y dependencias. Las reglas del negocio viven en `app/services/`. Las consultas y persistencia viven en `app/repositories/`.

## Requisitos

- Windows 64 bits
- Python 3.10 o superior
- PostgreSQL 18.6 en `localhost:5432`
- Base de datos existente: `herlles_support`

No ejecutes `CREATE DATABASE herlles_support`: la base ya existe y no debe borrarse ni recrearse.

## Configuracion local

Desde `back_herllex/`:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
copy .env.example .env
```

Edita `back_herllex/.env` y completa tus valores reales sin compartirlos:

```env
DATABASE_URL=postgresql+psycopg://postgres:MI_PASSWORD_REAL@localhost:5432/herlles_support
JWT_SECRET_KEY=MI_SECRET_JWT_REAL
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
FRONTEND_URL=http://localhost:5173
ENVIRONMENT=development
```

Si tu password de PostgreSQL contiene caracteres como `@`, `:`, `/`, `#`, `%` o `?`, aplica URL encoding antes de ponerlo en `DATABASE_URL`.

En desarrollo local se permite usar `postgres`. Para produccion se recomienda un usuario propio, por ejemplo `herlles_app`, sin permisos `SUPERUSER`, `CREATEDB` ni `CREATEROLE`.

## Alembic

Antes de migrar revisa el estado real:

```powershell
python -m alembic history
python -m alembic current
```

Luego ejecuta migraciones solo si el esquema corresponde con las revisiones esperadas:

```powershell
python -m alembic upgrade head
```

Si las tablas ya existen pero Alembic no tiene revision registrada, no borres tablas ni datos. Compara modelos, tablas y migraciones antes de usar `alembic stamp`.

## Seeds

```powershell
python -m app.seed
```

Usuarios demo del seed:

- `admin@herlles.com` / `123456`
- `tecnico@herlles.com` / `123456`
- `cliente@demo.com` / `123456`

## Ejecucion

```powershell
uvicorn app.main:app --reload
```

URLs utiles:

- `http://127.0.0.1:8000/docs`
- `http://127.0.0.1:8000/redoc`
- `http://127.0.0.1:8000/api/health`

`GET /api/health` ejecuta `SELECT 1`; solo responde `database: connected` si PostgreSQL responde.

## Tests

```powershell
python -m pytest
```

Los tests usan SQLite en memoria para validar flujos criticos sin depender de la contrasena local de PostgreSQL.

## Endpoints principales

- `POST /api/auth/login`
- `GET /api/auth/me`
- `GET /api/usuarios`
- `GET /api/clientes`
- `GET /api/sistemas`
- `GET /api/sistemas/{sistema_id}/modulos`
- `GET /api/tickets`
- `POST /api/tickets`
- `PATCH /api/tickets/{id}/asignacion`
- `PATCH /api/tickets/{id}/estado`
- `PATCH /api/tickets/{id}/clasificacion`
- `PATCH /api/tickets/{id}/prioridad`
- `GET /api/tickets/{id}/mensajes`
- `POST /api/tickets/{id}/mensajes`
- `GET /api/notificaciones`
- `GET /api/dashboard/admin`
- `GET /api/dashboard/tecnico`
- `GET /api/dashboard/cliente`

