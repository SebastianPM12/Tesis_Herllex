# Herlles Support Backend

Backend FastAPI para Herlles Support, integrado con el frontend React. Incluye tickets, gestion automatica ML, adjuntos locales, reportes y notificaciones internas. No incluye n8n, correo ni WhatsApp.

## Arquitectura

El backend separa `presentation`, `application`, `domain` e `infrastructure`. Consulta [ARCHITECTURE.md](ARCHITECTURE.md) para el arbol real, la direccion de dependencias y las limitaciones de los servicios heredados.

## Requisitos

- Windows 64 bits
- Python 3.11 o superior (integracion ML comprobada localmente con Python 3.14.7)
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

## Gestion automatica de tickets

`POST /api/tickets` conserva su request. En produccion carga los tres modelos SVM v1 incluidos en `app/infrastructure/ml/models/` al primer uso y los reutiliza en el proceso. Antes de deserializar cada `.joblib`, valida su SHA-256; no se cargan rutas arbitrarias. Las versiones de entrenamiento fijadas en `requirements.txt` son scikit-learn 1.8.0, joblib 1.5.3, NumPy 2.3.5 y SciPy 1.17.0. Los artefactos fueron creados con Python 3.13.5 y se comprobo su carga e inferencia con Python 3.14.7. No volver a entrenarlos ni interpretar los margenes SVM como probabilidades.

La base debe tener cuentas `TECNICO` inequívocas con los nombres completos **Angel García, Dario Espinoza y Miguel Gutiérrez**, exactamente como en `metadata_modelos_produccion_v1.json`. No se usan IDs fijos ni se reasignan etiquetas a usuarios de prueba. Si falta una cuenta, el endpoint responde 503 y revierte la creacion; no deja un ticket pendiente incompleto. `activo` determina elegibilidad, no representa disponibilidad horaria. Se calcula la carga actual (`ASIGNADO` + `EN_PROCESO`) de cada tecnico activo y se sigue el ranking SVM: gana el primero cuya carga no exceda en mas de un ticket la carga minima. La tolerancia de un ticket permite respetar la recomendacion ML ante diferencias pequenas y evita acumular dos o mas tickets adicionales en un mismo tecnico. A igual carga gana el mejor posicionado por el modelo.

Los campos predichos y finales siguen en `tickets`; `ticket_ml_predicciones` guarda version, fecha, margenes y la seleccion inicial con las cargas de ese momento. `confianza_clasificacion` permanece `NULL` porque `LinearSVC` no proporciona probabilidades calibradas. Solo el `SUPERVISOR_TECNICO` puede corregir categoria, prioridad y tecnico sin sobrescribir la prediccion original. El `ADMINISTRADOR` conserva los cambios excepcionales de estado, pero no estas correcciones ML. Los tests historicos sustituyen la dependencia de creacion solo dentro de su fixture; el endpoint de produccion siempre usa la gestion automatica.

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

### Usuario supervisor de desarrollo

El comando es idempotente, reutiliza el hashing de la aplicacion y no guarda ni imprime la credencial:

```powershell
$securePassword = Read-Host "Contrasena temporal" -AsSecureString
$pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $env:SUPERVISOR_TEMPORARY_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
    python ensure_supervisor.py
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
    Remove-Item Env:SUPERVISOR_TEMPORARY_PASSWORD -ErrorAction SilentlyContinue
}
```

La cuenta sintetica predeterminada es `supervisor.tecnico@example.com` y exige cambiar la contrasena en el primer ingreso.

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

