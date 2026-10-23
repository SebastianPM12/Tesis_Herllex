# Arquitectura del backend

## Estructura y responsabilidades

```text
app/
  domain/                 Reglas puras: tickets, adjuntos, roles, excepciones
  application/            Casos de uso, comandos, ports y errores de aplicacion
    tickets/              Creacion, asignacion, estados y decisiones del cliente
    attachments/          Carga y consulta de evidencias
    analytics/            Consultas y definiciones de indicadores
    ports/                Contratos de persistencia y almacenamiento
  infrastructure/         Adaptadores: SQLAlchemy/PostgreSQL, archivos, seguridad, reloj
    database/models/      Mapeo ORM del esquema persistido
    database/repositories/ Repositorios SQLAlchemy heredados
    tickets/              Unit of Work SQLAlchemy y scheduler
    attachments/          Unit of Work y almacenamiento local
    analytics/            Consultas SQLAlchemy
    ml/                   Carga controlada e inferencia de tres modelos SVM
    services/             Servicios heredados en transicion
  presentation/api/       FastAPI: routers, schemas, dependencias, errores HTTP
  main.py                 Composicion de FastAPI y ciclo de vida
  seed.py                 Carga inicial explicita
```

`Domain` contiene entidades de lectura para los casos de uso migrados, estados, roles, politicas de autorizacion y transiciones. No importa FastAPI, Pydantic, SQLAlchemy ni JWT. `Application` decide la secuencia de una operacion y depende de contratos (`TicketUnitOfWork`, `AttachmentUnitOfWork`, `FileStorage`, `AnalyticsQuery`), no de sus implementaciones. Los comandos son datos de entrada independientes de HTTP. `Infrastructure` implementa dichos contratos con SQLAlchemy, PostgreSQL y almacenamiento local; tambien aloja configuracion, hashing/JWT y reloj. `Presentation` valida peticiones con Pydantic, resuelve la identidad con FastAPI, traduce errores a HTTP y compone los casos de uso con adaptadores concretos. El limitador de login es una preocupacion de Presentation.

```mermaid
flowchart TD
    P[Presentation: FastAPI y Pydantic] --> A[Application: casos de uso y ports]
    A --> D[Domain: reglas y entidades]
    I[Infrastructure: adaptadores] -. implementa ports .-> A
    I --> D
    I --> DB[(PostgreSQL)]
    I --> FS[(Archivos locales)]
    P -. compone adaptadores en dependencies .-> I
```

Las flechas discontinuas de composicion/implementacion no invierten la dependencia del codigo de negocio: Application define el port; Infrastructure lo implementa. Presentation conoce el adaptador en la frontera de composicion. Por ejemplo, `POST /api/tickets/{id}/no-conformidad` pasa del router a `CustomerDecision`, que usa `TicketUnitOfWork`; la dependencia de FastAPI instancia `SqlAlchemyTicketUnitOfWork`. La decision, estado, historial y notificacion se confirman en una transaccion. `PATCH /api/tickets/{id}/estado` delega la seleccion del caso de uso a `UpdateTicketStatus`, no al router. Para adjuntos, el reloj se inyecta desde la frontera externa; Application no importa el reloj de Infrastructure.

## SOLID y alcance de la migracion

La inversion de dependencias (DIP) aparece en los ports de Application y sus implementaciones externas. Los casos de uso separan responsabilidades (SRP): crear, asignar, cambiar estado, decidir conformidad, cargar evidencia y consultar indicadores. Los adaptadores pueden sustituirse en pruebas con dobles de `UnitOfWork` sin levantar FastAPI ni PostgreSQL. Las politicas puras del dominio se prueban de forma aislada. `tests/test_architecture.py` comprueba que Domain/Application no importen frameworks o capas externas y que Infrastructure no importe Presentation.

La migracion es **incremental, no completa**. Los routers CRUD heredados aun utilizan servicios de `app/infrastructure/services` y modelos ORM en algunos puntos; esos servicios combinan persistencia y parte de la logica de aplicacion. Se elimino su dependencia inversa de schemas Pydantic de Presentation, pero no se invento una segunda implementacion paralela de cada CRUD. Una siguiente migracion debe extraer casos de uso y puertos para esos flujos, mover el mapeo ORM al adaptador y dejar los routers como traductores HTTP. Esta deuda no afecta la direccion de dependencias de los casos de uso ya migrados, pero impide afirmar que **todo** el backend es Clean Architecture estricta.

Inventario de servicios heredados: `AuthService` y `UserService` combinan gestion de cuentas, validaciones y acceso a datos; `ClientService`, `SystemService` y `ClientSystemService` combinan CRUD y reglas de asociacion; `TicketService` sirve lecturas y serializacion con autorizacion; `TicketHistoryService` y `NotificationService` escriben/leen registros; `CatalogService` consulta catalogos. Su acoplamiento a SQLAlchemy justifica mantenerlos en Infrastructure por ahora. No deben importarse desde Domain/Application. En especial, las futuras migraciones de autenticacion y de CRUD deben separar las decisiones de negocio del repositorio, preservando los contratos HTTP y las transacciones actuales. Los routers heredados que reciben `Session`/`User` ORM son deuda de frontera; el endpoint de salud hace una consulta SQL deliberada para verificar la base.

## Integracion ML v1

`TicketPredictionPort` vive en Application; `JoblibTicketPredictor` implementa el contrato en Infrastructure. La dependencia de FastAPI compone `CreateManagedTicket` con el predictor, `TicketUnitOfWork` y `SqlAlchemyAutomaticTicketAdapter`. Domain y Application no importan `joblib`, scikit-learn ni archivos fisicos. El endpoint conserva el request de creacion; prediccion, resolucion de etiquetas, asignacion, estado, historial, notificaciones y metadatos se confirman en una sola transaccion. Un fallo de modelo, catalogo o correspondencia de tecnico produce 503 y rollback; no se fabrica una prediccion ni se deja un `PENDIENTE` con tecnico.

El modelo de asignacion devuelve margenes `decision_function` por clase; no son probabilidades. Los tres labels se resuelven por nombre completo normalizado contra cuentas `TECNICO` reales y unicas. La elegibilidad usa `usuarios.activo`; no existe disponibilidad horaria persistida. Las filas de usuarios candidatos se bloquean en PostgreSQL durante la seleccion. Entre los activos, la carga minima se calcula con tickets `ASIGNADO` + `EN_PROCESO`; se selecciona el primero del ranking ML cuya carga sea como maximo la minima mas un ticket. Asi el ranking decide dentro de una diferencia operativa acotada y una brecha de dos tickets desplaza a un candidato sobrecargado. Una etiqueta no resoluble detiene la operacion. El nombre del sistema, titulo y descripcion se concatenan con espacios para el modelo de asignacion; categorizacion y prioridad reciben titulo y descripcion.

`tickets` ya tenia columnas de categoria, prioridad y tecnico predichos/finales. La migracion aditiva `20261020_0001` crea `ticket_ml_predicciones` para version, fecha, margenes y una instantanea de la seleccion inicial (tecnico elegido, candidatos y cargas). Una correccion posterior cambia solo el valor final y agrega historial; no modifica la prediccion ni esa instantanea. `confianza_clasificacion` queda nula: no hay calibracion de probabilidades. Los modelos se cargan una vez por proceso al primer uso, desde archivos y checksums conocidos del proyecto. No se recalcularon metricas ni se modificaron los datos historicos.

El scheduler en proceso ejecuta cada hora y se reintenta tras reiniciar; con varios workers puede haber ejecuciones concurrentes, protegidas por bloqueo de fila e idempotencia. Para despliegues distribuidos se necesitara un scheduler externo o un unico worker de jobs.

Los timestamps persistidos siguen UTC naive, igual que el esquema existente. El plazo de siete dias habiles cuenta solo lunes a viernes a la misma hora UTC; no considera feriados. `fecha_resolucion` representa la resolucion vigente, por lo que vuelve a `NULL` al retornar a atencion. Las resoluciones anteriores permanecen en `ticket_historial`; reportes siguen usando `fecha_resolucion - fecha_creacion` para la resolucion vigente.

## Definiciones operativas de analytics

`app/application/analytics/definitions.py` centraliza los estados: activos = `PENDIENTE`, `ASIGNADO`, `EN_PROCESO`; pendiente de conformidad = `RESUELTO`; finalizado = `CERRADO`. Los conteos de Dashboard y Reportes leen el estado actual de cada fila de `tickets`, no el numero de eventos del historial. La carga tecnica activa incluye solo tickets asignados a un tecnico cuyo estado actual es `ASIGNADO` o `EN_PROCESO`. Los KPI `criticos` y `altaOCritica`, y la lista de tickets criticos, se limitan a activos; la distribucion `ticketsPorPrioridad` describe todos los tickets del alcance del rol.

El tiempo promedio de resolucion usa solo `fecha_resolucion - fecha_creacion` no negativa en tickets actualmente `RESUELTO` o `CERRADO`. Un retorno a `EN_PROCESO` limpia `fecha_resolucion` y `fecha_cierre`; una nueva resolucion fija la fecha vigente. El cierre automatico conserva `fecha_resolucion`. `ticketsPorMes` y la serie `creados` usan `fecha_creacion` (una vez por ticket); la serie `resueltos` usa la resolucion vigente, no el numero de eventos historicos. Los filtros tabulares consultan el estado persistido actual. No hay contadores auxiliares que sincronizar.

Para los analisis de tesis, las horas de registro estimadas de expedientes historicos dentro de 08:00-16:00 no son tiempos observados exactos. Deben distinguirse de `fecha_creacion` capturada automaticamente para tickets nuevos; este sistema no infiere ni corrige la procedencia de registros historicos.
