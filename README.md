# Herlles Support

Sistema web de gestion de incidencias: frontend React/Vite y backend FastAPI/PostgreSQL. La clasificacion, prioridad y asignacion inicial utilizan los tres modelos activos de Regresion Logistica + TF-IDF incluidos en `back_herllex/app/infrastructure/ml/models/`.

## Qué hace el sistema

Herlles Support registra incidencias de **software** de las empresas cliente, las distribuye al equipo técnico y permite seguir su atención hasta el cierre. Incluye evidencias, historial, notificaciones internas, paneles e informes. No gestiona incidencias de hardware ni envía correo, WhatsApp o mensajes por n8n.

Cada empresa puede usar varios sistemas y un mismo sistema puede pertenecer a varias empresas. La tabla `cliente_sistemas` guarda esas asociaciones. El registro de una incidencia pide **sistema, título y descripción**; no pide módulo. El backend comprueba que el sistema esté asociado a la empresa del cliente autenticado.

### Roles y permisos

| Rol | Qué hace |
| --- | --- |
| `CLIENTE` | Registra incidencias para su empresa, consulta las incidencias que le permite el backend, adjunta evidencias y evalúa la solución. Si el ticket fue creado por un cliente, solo ese creador registra la conformidad o no conformidad. |
| `TECNICO` | Ve y atiende los tickets que tiene asignados, registra la solución y pasa el ticket de `ASIGNADO` a `EN_PROCESO` y de `EN_PROCESO` a `RESUELTO`. |
| `SUPERVISOR_TECNICO` | Ve los tickets, revisa la predicción original y puede validar o corregir categoría, prioridad y técnico. No administra clientes, sistemas ni usuarios. |
| `ADMINISTRADOR` | Administra usuarios, clientes, sistemas y asociaciones cliente-sistema; consulta tickets, auditoría administrativa, paneles e informes. Si registra un ticket, decide sobre la solución y puede corregir una conformidad accidental durante 24 horas. Puede hacer cambios excepcionales de estado según las transiciones permitidas, pero no corrige las decisiones ML como supervisor. |

Los cuatro roles están definidos en el sistema. Un administrador **asigna roles existentes a usuarios**; esta entrega no incluye creación de roles nuevos. Todos los roles tienen una página de perfil para editar sus datos personales y cambiar su propia contraseña, sin editar desde allí su rol ni su empresa. La autorización definitiva se comprueba en FastAPI, no solo en los menús de React.

### Recorrido de una incidencia

1. El cliente, o el administrador en nombre de una empresa, registra sistema, título y descripción. El backend verifica permisos y asociación cliente-sistema.
2. Los tres modelos LR predicen categoría, prioridad y un ranking de técnicos. El backend selecciona un técnico real y activo aplicando el ranking y la carga de trabajo; guarda la predicción original y deja el ticket en `ASIGNADO`. `PENDIENTE` es el estado inicial transitorio durante esa operación.
3. El supervisor puede confirmar la decisión sin cambios o corregir los valores finales. La predicción original permanece registrada para trazabilidad.
4. El técnico asignado pasa a `EN_PROCESO`, atiende el caso y registra una solución antes de pasarlo a `RESUELTO`.
5. Quien registró el ticket, sea CLIENTE o ADMINISTRADOR, puede dar conformidad y pasarlo a `CERRADO`, indicar no conformidad con un motivo y devolverlo a `EN_PROCESO` con el mismo técnico, o corregir una conformidad accidental dentro de las primeras 24 horas. Ningún otro usuario de la empresa puede decidir en su lugar.
6. Si el creador no responde, el proceso de cierre automático revisa los tickets `RESUELTO` y los cierra tras **siete días hábiles**. El cálculo actual cuenta lunes a viernes; no incorpora un calendario de feriados.

El flujo normal de estados es `PENDIENTE → ASIGNADO → EN_PROCESO → RESUELTO → CERRADO`. Los cambios excepcionales de estado tienen reglas propias y quedan registrados. El historial del ticket, las revisiones ML y las notificaciones cumplen funciones diferentes: trazabilidad, revisión de la predicción y avisos dirigidos a usuarios, respectivamente.

### Cómo participa Machine Learning

- Los modelos activos son `modelo_lr_categorizacion_final.joblib`, `modelo_lr_priorizacion_final.joblib` y `modelo_lr_asignacion_final.joblib`. **Los antiguos SVM no son necesarios para ejecutar esta versión** y no se incluyen en Git.
- Para categoría y prioridad se construye `"{titulo}. {descripcion}"`. Para asignación se construye `"{sistema}. {titulo}. {descripcion}"`, con los mismos campos usados al entrenar.
- El cargador `app/infrastructure/ml/joblib_predictor.py` comprueba el SHA-256, la tarea, las clases y el archivo `informe_reentrenamiento.json` antes de cargar los modelos. `predict_proba` proporciona probabilidades por clase; no están calibradas ni garantizan acierto.
- El ranking de asignación se cruza con cuentas `TECNICO` reales mediante el nombre completo. Solo participan técnicos activos. La carga operativa es el número de tickets en `ASIGNADO` y `EN_PROCESO`. Se elige el primer técnico del ranking cuya carga no supere en más de **un ticket** la carga mínima de los elegibles. No hay un campo de disponibilidad horaria.
- Si falta un modelo, una etiqueta no corresponde de forma única a una cuenta o no hay técnico elegible, la operación devuelve error y **no guarda un ticket incompleto**: se revierte toda la creación.
- La predicción original y su versión quedan guardadas; las correcciones del supervisor actualizan los valores finales sin reescribirla. Los registros históricos conservan el algoritmo con el que se generaron.

Los modelos finales se ajustaron con 576 registros históricos; las métricas experimentales corresponden a la partición 70/30 previa. No deben interpretarse predicciones sobre los 576 registros como una nueva evaluación independiente.

## Estructura del proyecto

```text
app_Herllex/                       React + Vite + TypeScript
  src/routes/                      Rutas protegidas por rol
  src/pages/                       Pantallas por rol
  src/services/httpClient.ts       Axios, token Bearer y manejo de 401
back_herllex/                      FastAPI + PostgreSQL
  app/presentation/api/            Routers, schemas, autenticación HTTP
  app/application/                 Casos de uso y puertos
  app/domain/                      Entidades y reglas de negocio
  app/infrastructure/              SQLAlchemy, servicios, archivos y modelos ML
  requirements.txt                 Dependencias Python de ejecución
```

La dirección principal de dependencias es `presentation → application → domain`; `infrastructure` implementa los puertos que necesitan los casos de uso. Parte de los servicios administrativos conserva código de la arquitectura anterior; el proyecto aplica esta separación de forma incremental. Los `.joblib` pertenecen a infraestructura y las reglas del dominio no importan scikit-learn.

## Requisitos locales

- Python 3.14.7 (version probada con los modelos incluidos).
- PostgreSQL 18 y una **copia completa y actualizada** de `herlles_support` con tablas, catálogos, usuarios y datos.
- Node.js y npm.

## Backend

Desde `back_herllex/` en PowerShell:

```powershell
py -3.14 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Configura en `.env` tu `DATABASE_URL` local, `FRONTEND_URL=http://localhost:5173` y un `JWT_SECRET_KEY` aleatorio de al menos 32 caracteres. El backend no arranca si falta o es débil. Puedes generarlo con `py -3.14 -c "import secrets; print(secrets.token_urlsafe(48))"` y copiar el resultado a `.env`; nunca subas ese archivo a Git. Las contraseñas con caracteres reservados deben codificarse para la URL.

Esta entrega incluye `back_herllex/alembic.ini` y el historial Alembic. Si tu compañero restaura una copia completa de PostgreSQL que incluye `alembic_version`, primero debe consultar `python -m alembic current` desde `back_herllex/`; no debe volver a aplicar migraciones que ya figuren en esa copia. Para una base vacía, puede ejecutar `python -m alembic upgrade head` después de configurar `DATABASE_URL`. La revisión actual del proyecto es `20261227_0001`.

Para crear un administrador local o establecerle una contrasena temporal, ejecuta ` .\.venv\Scripts\python.exe crear_admin.py `. El script pide el correo y la contrasena sin imprimirla, utiliza el rol existente `ADMINISTRADOR` y exige cambiar la contrasena al ingresar. Inicia el servidor:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

API: `http://127.0.0.1:8000/docs`; salud: `http://127.0.0.1:8000/api/health`.

## Frontend

Desde `app_Herllex/`:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Abre `http://localhost:5173`. `VITE_API_URL` debe apuntar a `http://127.0.0.1:8000`.

## Datos para operar

Git contiene el código, los modelos activos y las migraciones Alembic. **No contiene la base de datos ni sus archivos de evidencia**. Tu compañero debe disponer de la copia completa de PostgreSQL por separado o preparar una base nueva. Configura `DATABASE_URL` con el usuario, contraseña, host y puerto. En la base local actual, `alembic_version` es `20261227_0001`; también deben existir las siete categorías vigentes, sin `CONSULTA`.

### Pretest importado

Los 576 registros de `pre-test.xlsx` están en la base local como tickets visibles de solo lectura (`PRE-2026-0001` a `PRE-2026-0576`). No se incluyen el Excel ni la base en Git. Sus 483 casos con fecha de resolución y solución figuran como RESUELTO; los 93 sin fecha figuran como ASIGNADO solo para representarlos, sin afirmar que sigan abiertos. Ninguno tiene fecha de cierre. El historial conserva el ID interno y módulo originales. No se ejecutó ML sobre ellos.

Los registros del pretest no generan notificaciones, no se cierran automáticamente, no admiten cambios ni adjuntos y no cuentan como carga actual de técnicos ni en el Dashboard operativo. Reportes sí puede consultarlos mediante filtros de fecha. La prioridad mostrada procede del campo «Prioridad sugerida» del Excel; no es una predicción ML. Las tres cuentas creadoras de importación están inactivas y no representan a los autores originales, que el Excel no identifica.

Para reproducir la importación en una base sin tickets, primero ejecuta `python -m alembic upgrade head` y luego, desde `back_herllex/`, ejecuta `python import_pretest.py <ruta-del-excel>` para validar sin escribir. Tras revisar el resultado, ejecuta `python import_pretest.py <ruta-del-excel> --apply --actor-id <id-admin>`. El importador exige la huella SHA-256 del archivo revisado y hace una sola transacción.

La copia debe tener cuentas `TECNICO` activas con los nombres completos **Angel García, Dario Espinoza y Miguel Gutiérrez**, exactamente como figuran en `informe_reentrenamiento.json`. El sistema los identifica por nombre, no por ID fijo. Si faltan, un administrador puede crearlos desde la interfaz, siempre que ya existan los roles y catálogos. Sin técnicos válidos, el registro de tickets se revierte. Si hace falta recuperar el acceso administrador en una copia local, ejecuta `crear_admin.py` con el correo de una cuenta administradora existente; el respaldo contiene hashes, no contraseñas recuperables.

Los archivos de evidencia se almacenan en `back_herllex/storage/tickets` y deben copiarse por separado cuando existan.

### Archivos de evidencia

Un adjunto guarda sus metadatos en PostgreSQL, pero sus bytes se guardan en disco en `back_herllex/storage/tickets` o en la ruta configurada con `ATTACHMENT_STORAGE_PATH`. La configuración predeterminada permite hasta 10 MB por archivo y la operación admite hasta 10 archivos. El backend valida extensión, MIME y contenido. Actualmente solo el rol `CLIENTE` puede subir evidencias; su lectura y descarga respetan el acceso al ticket.

**Un respaldo completo requiere dos partes:** copia de PostgreSQL y copia del directorio de archivos. Git no contiene ninguna de ellas. Si restauras solo la base, las referencias de adjuntos pueden existir aunque sus archivos no estén presentes.

## Pantallas y API

| Área | Función |
| --- | --- |
| Inicio de sesión y Mi perfil | JWT, sesión, cambio obligatorio de contraseña temporal, actualización de datos personales y contraseña propia. |
| Tickets | Listado con filtros y paginación desde el backend, registro, detalle, historial, solución, decisiones del cliente y evidencias. |
| Supervisión | Comparar la predicción ML original con los valores actuales, validar o corregir y conservar cada revisión. |
| Administración | Gestión de usuarios, clientes, productos/sistemas y relaciones cliente-sistema; consulta de auditoría de cuentas y administración. |
| Notificaciones | Avisos internos personales, contador de no leídas y marcado individual o general como leídas. |
| Dashboard y reportes | Indicadores por el alcance del rol, distribución de tickets, carga de técnicos y filtros de periodo. El reporte incluye TPR desde `fecha_creacion` hasta `fecha_resolucion` y RRI de tickets en `RESUELTO` o `CERRADO` entre todos los registrados en el periodo. Los reabiertos que sigan activos no cuentan como resueltos. Para pretest y postest, anota los valores y guarda una captura en cada fecha de corte. |

La API usa el prefijo `/api`. Algunos puntos de entrada: `POST /api/auth/login`, `GET /api/auth/me`, `GET/POST /api/tickets`, `GET /api/dashboard/{rol}`, `GET /api/reportes`, `GET /api/notificaciones` y `GET /api/health`. La lista completa, contratos y parámetros reales están en `http://127.0.0.1:8000/docs` una vez iniciado FastAPI.

El frontend usa una única instancia Axios que añade automáticamente `Authorization: Bearer <token>`. Un `401` limpia la sesión; un `403` indica falta de permiso. El backend vuelve a verificar rol, usuario activo y pertenencia a la empresa. Al elegir «recordarme», el token se guarda en `localStorage`; de lo contrario se usa `sessionStorage`.

La auditoría de cuentas y administración registra cambios nuevos de usuarios, incluidos los datos de Mi Perfil, y eventos de cambio de contraseña sin almacenar la clave ni su hash. También registra cambios de clientes, sistemas y asociaciones. El historial del ticket registra eventos de la incidencia. Estos mecanismos no registran cada clic ni todos los accesos al sistema.

## Compilar y publicar en otra PC

Los comandos anteriores levantan el sistema **en modo de desarrollo local**. Para compilar el frontend desde `app_Herllex/`:

```powershell
npm run build
```

El resultado está en `app_Herllex/dist/`; publícalo con un servidor estático que devuelva `index.html` para las rutas de React. El backend debe permanecer en ejecución con acceso a PostgreSQL, a los modelos LR y al directorio persistente de adjuntos. Ajusta `VITE_API_URL` **antes** de compilar y `FRONTEND_URL` en el backend al origen real del frontend para CORS; reinicia el backend después de cambiar su configuración.

El cierre automático se ejecuta dentro del proceso FastAPI y revisa los casos cada hora. Debe haber al menos un proceso backend activo para que funcione. Si se despliegan varios procesos o servidores, revisa cómo coordinar ese planificador para evitar ejecuciones simultáneas.

### Comprobaciones rápidas

```powershell
# Con el backend en ejecución
Invoke-RestMethod http://127.0.0.1:8000/api/health

# Desde app_Herllex/
npm run build
```

`GET /api/health` debe indicar conexión con PostgreSQL. Después, comprueba que puedes iniciar sesión, cargar clientes y sistemas y registrar un ticket con un sistema asociado y los tres técnicos ML disponibles. La versión publicada en Git contiene el código de ejecución; las pruebas automatizadas y los modelos SVM históricos se guardaron fuera de esta entrega.

### Si algo falla

- **«No se pudo conectar con el backend»**: revisa que Uvicorn esté activo, `VITE_API_URL` apunte al host y puerto correctos y `FRONTEND_URL` permita el origen del frontend.
- **El backend no inicia o `/api/health` falla**: comprueba PostgreSQL, `DATABASE_URL`, dependencias instaladas y que la copia de la base tenga las tablas esperadas.
- **No se puede registrar un ticket por gestión automática**: verifica que estén los tres `.joblib` LR, `informe_reentrenamiento.json`, las siete categorías finales y una cuenta `TECNICO` activa e inequívoca por cada etiqueta del modelo. El fallo revierte la creación.
- **Un adjunto figura pero no descarga**: revisa que se haya copiado también `storage/tickets` al restaurar la base.
- **Una ruta del frontend funciona desde el menú pero no al recargar**: configura el servidor estático para servir `index.html` en rutas desconocidas.
