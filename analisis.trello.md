# Análisis del tablero Trello H-L y requerimientos para kanban.maurocastro.cl

## 1. Objetivo

Construir en `kanban.maurocastro.cl` una aplicación web de tablero Kanban inspirada en el tablero privado **H-L** de Trello, conservando los flujos que resultan útiles para coordinar trabajo entre una persona y distintos agentes de IA, sin intentar copiar la marca, el código ni todos los productos secundarios de Trello.

Este documento se basa en una inspección de solo lectura del tablero H-L realizada el 11 de diciembre de 2026 con la sesión autenticada del propietario. El repositorio local, al momento del análisis, solo contiene un `README.md`; por lo tanto, estas especificaciones sirven como base funcional y técnica inicial.

## 2. Alcance de la observación

### 2.1 Elementos confirmados en el tablero H-L

El tablero observado tiene:

- Nombre del tablero: **H-L**.
- Cinco listas ordenadas horizontalmente:
  1. `pendientes` — 3 tarjetas.
  2. `Codex` — 2 tarjetas.
  3. `AgenteIamiko` — 0 tarjetas.
  4. `Claude` — 1 tarjeta.
  5. `Por revisar` — 0 tarjetas.
- Seis tarjetas visibles:
  - `tarea 1`, `tarea 4` y `tarea 5` en `pendientes`.
  - `tarea 2` y `tarea 3` en `Codex`.
  - `Titulo de tarjeta` en `Claude`.
- Contadores de tarjetas en cada lista.
- Acción para añadir una tarjeta dentro de cada lista.
- Acción para crear una tarjeta a partir de una plantilla.
- Acción para añadir otra lista.
- Menú de acciones por lista.
- Edición del nombre del tablero y de los nombres de las listas.
- Apertura de una tarjeta en un panel/modal superpuesto, manteniendo el tablero como contexto de fondo.
- Cambio de una tarjeta de una lista a otra.
- Posibilidad de marcar una tarjeta como completada.
- Etiquetas de color; `tarea 1` muestra una etiqueta verde sin texto.
- Fecha y hora de vencimiento; `tarea 1` muestra `12 dic, 16:23` y el estado visual `Vence pronto`.
- Indicadores compactos en la tarjeta para descripción, vencimiento y avance de checklist.
- Descripción enriquecida en el detalle; `tarea 1` contiene `descripcion de tarea 1`.
- Checklists con porcentaje, barra de progreso y elementos marcables. En `tarea 1` se observan 0 de 3 elementos completados:
  - `checklist task 1`
  - `chk task 2`
  - `tarea 3`
- Miembros asignables.
- Adjuntos.
- Portada de tarjeta.
- Comentarios y actividad en un panel lateral.
- Registro de actividad automático; por ejemplo, la creación de una tarjeta y la lista donde fue añadida.
- Búsqueda global, filtros de tarjetas y menú del tablero.
- Controles de visibilidad y uso compartido.
- Navegación adicional hacia bandeja de entrada, planificador y selector de tableros.
- Accesibilidad básica mediante nombres semánticos en botones, encabezados, listas, checkboxes y campos editables.

### 2.2 Elementos que no fueron verificados

No se probaron acciones destructivas ni mutaciones en Trello. Tampoco se verificaron en profundidad automatizaciones, Power-Ups, plantillas, adjuntos reales, notificaciones, búsqueda, filtros avanzados, historial completo, reglas de visibilidad ni colaboración simultánea. Se describen más adelante como requisitos recomendados cuando son necesarios para que el producto sea coherente, no como reproducción confirmada de una configuración específica del tablero H-L.

## 3. Enfoque del producto

El producto debe priorizar un flujo simple de coordinación de trabajo:

```text
Pendiente -> Asignado a un agente -> Por revisar -> Completado/Archivado
```

Las listas deben ser configurables. Los nombres `Codex`, `AgenteIamiko` y `Claude` sugieren que una lista puede representar tanto una etapa como un ejecutor. La aplicación no debe codificar esos nombres ni asumir que todas las columnas son estados fijos.

El MVP debe ofrecer un tablero rápido, claro y utilizable por una sola persona. El diseño de datos y permisos debe permitir colaboración futura sin obligar a construir de inmediato toda la complejidad de Trello.

## 4. Requerimientos funcionales

### RF-01. Autenticación y sesión

- El sitio debe exigir autenticación para acceder a tableros privados.
- La sesión debe persistir de forma segura entre recargas y expirar de forma controlada.
- Debe existir cierre de sesión.
- El MVP puede iniciar con un único propietario, pero los modelos deben admitir usuarios adicionales.
- No se deben almacenar contraseñas en texto plano. Si se usan credenciales locales, deben almacenarse con un algoritmo de hash resistente como Argon2id o bcrypt.
- Las cookies de sesión deben usar `HttpOnly`, `Secure` y una política `SameSite` adecuada.

### RF-02. Tableros

- Crear, consultar, renombrar y archivar tableros.
- Mostrar el nombre del tablero en la cabecera y permitir su edición en línea al propietario.
- Permitir marcar un tablero como favorito en una fase posterior al MVP.
- Guardar una preferencia visual de fondo o color por tablero.
- Incluir un menú con acciones del tablero: configuración, miembros, actividad, exportación y archivo.
- Una URL estable debe identificar cada tablero, idealmente mediante un `slug` legible y un identificador interno no predecible.

### RF-03. Listas o columnas

- Mostrar las listas en orden horizontal y permitir desplazamiento horizontal cuando no quepan en la pantalla.
- Crear una lista desde el extremo final del tablero.
- Editar el nombre en línea.
- Mostrar la cantidad de tarjetas activas.
- Reordenar listas con arrastrar y soltar y también mediante una alternativa accesible basada en botones/teclado.
- Proporcionar un menú de acciones: añadir tarjeta, renombrar, mover, ordenar, archivar tarjetas y archivar lista.
- Mantener una posición persistente independiente del nombre.
- Una lista vacía debe conservar su área de destino para poder recibir tarjetas.

### RF-04. Tarjetas en el tablero

- Crear una tarjeta con un título como mínimo.
- Permitir creación rápida desde cualquier lista, sin abandonar el tablero.
- Mostrar en cada tarjeta, cuando corresponda:
  - Título.
  - Etiquetas por color y texto.
  - Fecha de vencimiento y estado temporal.
  - Icono de descripción.
  - Avance de checklist, por ejemplo `0/3`.
  - Miembros asignados.
  - Cantidad de comentarios y adjuntos.
  - Portada o miniatura.
- Reordenar tarjetas dentro de una lista.
- Mover tarjetas entre listas con arrastrar y soltar.
- Incluir una alternativa accesible para mover la tarjeta sin drag and drop.
- Poder marcar una tarjeta como completada sin eliminarla.
- Poder archivar una tarjeta. El archivo debe ser recuperable y no equivaler a borrado físico inmediato.
- La UI debe aplicar actualizaciones optimistas al mover o reordenar, con reversión y mensaje comprensible si el servidor rechaza el cambio.

### RF-05. Detalle de tarjeta

Al seleccionar una tarjeta se debe abrir un modal o panel superpuesto y la URL debe reflejar la tarjeta, permitiendo compartir el enlace y usar los botones Atrás/Adelante del navegador.

El detalle debe permitir:

- Editar título.
- Ver y cambiar la lista actual.
- Marcar o desmarcar como completada.
- Añadir, editar y eliminar una descripción.
- Usar Markdown seguro en la descripción; el HTML generado debe sanitizarse.
- Gestionar etiquetas.
- Asignar o retirar miembros.
- Definir fecha y hora de inicio opcional y vencimiento.
- Establecer recordatorio opcional.
- Añadir uno o más checklists.
- Añadir, editar, ordenar, completar y eliminar elementos de checklist.
- Mostrar porcentaje y barra de progreso calculados a partir de los elementos completados.
- Añadir adjuntos.
- Definir una portada.
- Consultar comentarios y actividad.
- Acceder a acciones secundarias: mover, copiar, duplicar, compartir enlace y archivar.
- Cerrar el detalle con botón, tecla `Escape` o navegación del navegador, devolviendo el foco a la tarjeta de origen.

### RF-06. Fechas y estados temporales

- Una tarjeta puede tener fecha/hora de vencimiento y zona horaria.
- El sistema debe distinguir al menos:
  - Sin fecha.
  - Próxima.
  - Vence pronto.
  - Vencida.
  - Completada dentro o fuera de plazo.
- El estado no debe depender únicamente del color; debe incluir texto o icono con etiqueta accesible.
- Las fechas deben almacenarse en UTC y presentarse en la zona horaria configurada, inicialmente `America/Santiago`.
- El umbral de `Vence pronto` debe ser configurable o estar documentado.

### RF-07. Etiquetas

- Crear etiquetas reutilizables dentro de un tablero.
- Cada etiqueta debe tener color y texto opcional.
- Una tarjeta puede tener varias etiquetas.
- La vista compacta puede alternar entre etiquetas expandidas y solo bandas de color.
- El color debe complementarse con texto accesible para no perder significado.

### RF-08. Checklists

- Una tarjeta puede contener múltiples checklists con nombre propio.
- Cada checklist contiene elementos ordenados y marcables.
- El progreso se calcula como `elementos completados / total`.
- Un checklist vacío debe mostrar 0%, sin división por cero.
- Los cambios deben generar eventos de actividad.

### RF-09. Comentarios y actividad

- Los usuarios autorizados pueden comentar en una tarjeta.
- Un comentario debe mostrar autor, fecha/hora y contenido.
- Debe permitirse editar y eliminar solo los comentarios propios, salvo privilegios administrativos.
- Las acciones importantes deben crear eventos automáticos: creación, movimiento, cambio de título, cambio de fecha, asignación, checklist, comentario, completado y archivo.
- La actividad debe ser inmutable para usuarios normales y ordenarse cronológicamente.
- La vista puede ofrecer un modo resumido y otro de detalles completos.

### RF-10. Adjuntos

- Adjuntar archivos mediante selector y arrastrar/soltar.
- Mostrar nombre, tipo, tamaño, autor y fecha de carga.
- Limitar extensiones y tamaño de archivo mediante configuración.
- Escanear o validar archivos antes de servirlos cuando el despliegue lo permita.
- Usar URLs firmadas o control de autorización; un archivo privado no debe quedar accesible con una URL pública permanente.
- Permitir usar una imagen adjunta como portada.

### RF-11. Miembros y permisos

- Roles mínimos:
  - `owner`: controla tablero, miembros y configuración.
  - `editor`: crea y modifica listas, tarjetas y comentarios.
  - `viewer`: acceso de solo lectura.
- Las comprobaciones deben ejecutarse en el servidor; ocultar botones en la interfaz no constituye autorización.
- La actividad debe registrar al actor real de cada operación.
- El diseño debe admitir miembros humanos y agentes. Para agentes conviene guardar `type: human | agent`, proveedor y un identificador de integración sin almacenar secretos en el registro del miembro.

### RF-12. Búsqueda y filtros

- Buscar tarjetas por título y descripción dentro del tablero.
- Filtrar por etiqueta, miembro, lista, estado de completado, fecha y vencimiento.
- Permitir combinar filtros.
- Mostrar con claridad cuándo hay filtros activos y ofrecer `Limpiar filtros`.
- El filtrado no debe alterar el orden persistido de las tarjetas.

### RF-13. Plantillas

- Fase posterior al MVP: convertir una tarjeta en plantilla y crear tarjetas desde ella.
- La plantilla puede incluir descripción, etiquetas, checklists y configuración de fechas relativas, pero no debe copiar actividad ni comentarios.

### RF-14. Integración con agentes de IA

Esta capacidad se deduce del uso de columnas con nombres de agentes y debe diseñarse de manera explícita:

- Asignar una tarjeta a un agente sin que el nombre de la lista sea la única señal de asignación.
- Estados de ejecución sugeridos: `queued`, `running`, `blocked`, `awaiting_review`, `succeeded`, `failed`, `cancelled`.
- Registrar fecha de inicio, término, intento, error resumido y enlace a resultados.
- Los agentes solo deben leer y modificar tableros autorizados mediante credenciales de alcance mínimo.
- Toda acción de un agente debe aparecer en la actividad con identidad diferenciada.
- Los comentarios o resultados generados por agentes deben etiquetarse como tales.
- Las operaciones deben ser idempotentes para evitar duplicados ante reintentos.
- Los secretos de integraciones deben vivir en un gestor de secretos o variables protegidas, nunca en tarjetas, comentarios ni el repositorio.
- El MVP puede omitir la ejecución automática y limitarse a la representación de agentes como miembros; la API debe quedar preparada.

### RF-15. Notificaciones

- Fase posterior al MVP: notificaciones dentro de la aplicación por asignación, mención, comentario y fecha próxima/vencida.
- Una notificación debe tener estado leído/no leído y un enlace al contexto exacto.
- Correo o push deben ser opcionales y configurables por el usuario.

### RF-16. Archivo, papelera y recuperación

- Archivar tarjetas, listas y tableros sin borrarlos físicamente.
- Permitir listar y restaurar elementos archivados.
- El borrado definitivo, si se implementa, debe requerir confirmación explícita, autorización elevada y un período de recuperación o copia de seguridad.

## 5. Experiencia de usuario e interfaz

### 5.1 Estructura de la pantalla de tablero

1. Cabecera global: identidad del sitio, búsqueda, acceso a tableros, notificaciones y perfil.
2. Cabecera del tablero: nombre, filtros, miembros y menú.
3. Lienzo Kanban: listas horizontales con tarjetas verticales.
4. Navegación secundaria opcional: selector de tablero y futuras vistas.
5. Modal/panel de tarjeta sobre el tablero.

### 5.2 Comportamiento visual

- El lienzo debe ocupar el alto disponible sin provocar doble scroll innecesario.
- Cada lista debe tener ancho consistente, encabezado fijo dentro de la lista y scroll vertical propio solo cuando aporte valor.
- Las tarjetas deben ser compactas, con jerarquía clara y áreas clicables suficientemente grandes.
- Durante un arrastre deben verse el elemento levantado, la posición de destino y la lista receptora.
- Debe existir retroalimentación para guardado, error, sincronización y ausencia de conexión.
- Los menús y modales deben cerrarse de forma predecible y conservar/restaurar el foco.
- El diseño debe funcionar en escritorio y móvil. En móvil se recomienda una lista por vez o desplazamiento horizontal con ajuste, más controles explícitos para mover tarjetas.

### 5.3 Accesibilidad

- Objetivo: WCAG 2.2 nivel AA.
- Navegación completa con teclado.
- Orden de foco coherente y foco visible.
- Encabezados y regiones semánticas.
- Nombres accesibles en botones de icono.
- Uso de listas y elementos de lista para representar columnas y tarjetas cuando sea compatible con el patrón de interacción.
- Mensajes mediante región `aria-live` para movimientos, guardados y errores.
- Alternativa al drag and drop mediante menú `Mover a...` y controles de orden.
- Contraste suficiente y ninguna información expresada solo mediante color.
- Al abrir un modal: encerrar el foco, anunciar el título y restaurar el foco al cerrar.

## 6. Reglas de negocio

- Todo tablero tiene un propietario.
- Una lista pertenece exactamente a un tablero.
- Una tarjeta activa pertenece exactamente a una lista y, por transitividad, a un tablero.
- Las posiciones de listas, tarjetas y checklist deben ser ordenables sin renumerar toda la colección en cada movimiento. Se pueden usar valores fraccionarios o claves de orden tipo LexoRank.
- Mover una tarjeta debe actualizar de forma atómica su lista y posición.
- El progreso de checklist es derivado, no un número editable manualmente.
- Completar una tarjeta no la archiva automáticamente.
- Archivar no borra.
- Los identificadores públicos no deben ser enteros secuenciales fáciles de enumerar.
- Cada mutación debe validar versión o fecha de actualización para detectar conflictos.
- Los eventos de actividad se escriben en la misma transacción lógica que la mutación que describen.

## 7. Modelo de datos propuesto

### Entidades principales

| Entidad | Campos esenciales |
| --- | --- |
| `users` | `id`, `name`, `email`, `password_hash`/proveedor, `avatar_url`, `timezone`, `created_at`, `disabled_at` |
| `boards` | `id`, `slug`, `name`, `owner_id`, `visibility`, `background`, `created_at`, `updated_at`, `archived_at` |
| `board_members` | `board_id`, `user_id`, `role`, `member_type`, `joined_at` |
| `lists` | `id`, `board_id`, `name`, `position`, `created_at`, `updated_at`, `archived_at` |
| `cards` | `id`, `list_id`, `title`, `description`, `position`, `completed_at`, `start_at`, `due_at`, `timezone`, `cover`, `version`, `created_by`, `created_at`, `updated_at`, `archived_at` |
| `labels` | `id`, `board_id`, `name`, `color`, `position` |
| `card_labels` | `card_id`, `label_id` |
| `card_members` | `card_id`, `user_id`, `assigned_at`, `assigned_by` |
| `checklists` | `id`, `card_id`, `name`, `position` |
| `checklist_items` | `id`, `checklist_id`, `text`, `position`, `completed_at`, `completed_by` |
| `comments` | `id`, `card_id`, `author_id`, `body`, `created_at`, `updated_at`, `deleted_at` |
| `attachments` | `id`, `card_id`, `uploader_id`, `storage_key`, `filename`, `mime_type`, `size`, `created_at` |
| `activity_events` | `id`, `board_id`, `card_id`, `actor_id`, `actor_type`, `event_type`, `metadata_json`, `created_at` |
| `agent_runs` | `id`, `card_id`, `agent_member_id`, `status`, `idempotency_key`, `started_at`, `finished_at`, `result_url`, `error_summary` |
| `notifications` | `id`, `user_id`, `event_id`, `read_at`, `created_at` |

### Índices mínimos

- Listas por `(board_id, position)`.
- Tarjetas activas por `(list_id, position)`.
- Fechas por `(due_at, archived_at)`.
- Actividad por `(board_id, created_at desc)` y `(card_id, created_at desc)`.
- Búsqueda por título/descripción mediante índice de texto completo si la base elegida lo soporta.
- Unicidad de `boards.slug` o combinación de propietario/slug.
- Unicidad de `agent_runs.idempotency_key` dentro de la integración correspondiente.

## 8. API propuesta

Puede implementarse como REST o mediante acciones de servidor tipadas. Si se usa REST, las rutas mínimas serían:

```text
GET    /api/boards/:boardId
PATCH  /api/boards/:boardId

POST   /api/boards/:boardId/lists
PATCH  /api/lists/:listId
POST   /api/lists/reorder
DELETE /api/lists/:listId             # archiva

POST   /api/lists/:listId/cards
GET    /api/cards/:cardId
PATCH  /api/cards/:cardId
POST   /api/cards/:cardId/move
POST   /api/cards/:cardId/complete
DELETE /api/cards/:cardId             # archiva

POST   /api/cards/:cardId/checklists
POST   /api/checklists/:id/items
PATCH  /api/checklist-items/:id

POST   /api/cards/:cardId/comments
PATCH  /api/comments/:commentId
DELETE /api/comments/:commentId

POST   /api/cards/:cardId/attachments
GET    /api/boards/:boardId/activity
GET    /api/boards/:boardId/search
```

Requisitos transversales de la API:

- Autorización por recurso en cada endpoint.
- Validación de entradas con esquemas compartidos.
- Límites de tamaño y rate limiting.
- Protección CSRF si la autenticación usa cookies.
- Respuestas de error consistentes con código, mensaje seguro y `requestId`.
- Control de concurrencia con `version` o `updatedAt`.
- Claves de idempotencia para ejecuciones de agentes y operaciones reintentables.
- Paginación por cursor para actividad, comentarios y búsquedas grandes.

## 9. Sincronización y colaboración

Para un solo usuario, el MVP puede trabajar con solicitudes HTTP y actualización optimista. La arquitectura debería permitir añadir posteriormente Server-Sent Events o WebSocket para:

- Movimientos de tarjetas y listas en tiempo real.
- Comentarios y actividad nuevos.
- Presencia de usuarios.
- Estado de ejecución de agentes.

Cuando dos sesiones editan el mismo elemento, el servidor debe detectar versiones antiguas. Para campos simples puede ofrecer recarga o sobrescritura consciente; para movimientos debe resolver usando la posición y versión más recientes, nunca perder silenciosamente una operación.

## 10. Seguridad, privacidad y auditoría

- Aplicar control de acceso a nivel de tablero y recurso relacionado.
- Sanitizar Markdown y cualquier contenido renderizado.
- Escapar contenido por defecto y establecer una Content Security Policy.
- Validar MIME, extensión y tamaño de adjuntos.
- Usar almacenamiento privado para archivos.
- Añadir protección contra CSRF, XSS, inyección, SSRF en importaciones y abuso de URLs externas.
- No registrar tokens, cookies, contraseñas, contenido confidencial de tarjetas ni claves de agentes.
- Rotar y separar secretos por entorno.
- Registrar eventos de seguridad y acciones administrativas.
- Realizar copias de seguridad verificables y documentar restauración.
- Definir retención para actividad, comentarios eliminados y adjuntos.
- Incluir exportación del tablero en JSON y, posteriormente, importación controlada.

## 11. Requerimientos no funcionales

### Rendimiento

- Carga inicial del tablero utilizable en menos de 2,5 s en una conexión razonable para un tablero de hasta 1.000 tarjetas.
- Interacción visual de drag and drop a 60 fps en equipos de escritorio comunes.
- Respuesta optimista inmediata; confirmación típica del servidor inferior a 500 ms en la misma región.
- Virtualizar listas o tarjetas cuando el volumen haga costoso renderizar todo el tablero.

### Confiabilidad

- Las mutaciones deben ser transaccionales o compensables.
- Ningún error de red debe hacer desaparecer una tarjeta sin aviso.
- Reintentos solo para operaciones idempotentes.
- Health checks y migraciones de base de datos versionadas.

### Observabilidad

- Logs estructurados con `requestId`, usuario/actor y tipo de operación, evitando datos sensibles.
- Métricas de latencia, errores, autenticación, movimientos y ejecuciones de agentes.
- Seguimiento de excepciones en cliente y servidor.
- Auditoría separada de la actividad visible del producto cuando sea necesario.

### Compatibilidad

- Versiones actuales de Chrome, Edge, Firefox y Safari.
- Diseño responsive desde 360 px de ancho.
- Soporte táctil y de teclado.
- Zona horaria y textos preparados para internacionalización, aunque el lanzamiento sea en español.

## 12. Arquitectura sugerida

Dado que el repositorio aún no define una tecnología, una opción pragmática sería:

- Frontend y backend web: Next.js con TypeScript.
- UI: componentes accesibles y estilos propios; evitar depender de la estructura visual exacta de Trello.
- Drag and drop: una biblioteca con soporte de teclado, sensores táctiles y listas múltiples.
- Persistencia: PostgreSQL.
- ORM/migraciones: Prisma, Drizzle o equivalente.
- Sesiones: solución madura compatible con cookies seguras y autorización en servidor.
- Archivos: almacenamiento S3-compatible privado.
- Cola de trabajos: solo cuando se incorporen recordatorios, notificaciones o ejecución de agentes.
- Tiempo real: SSE como primera opción si solo se necesitan eventos servidor-cliente; WebSocket si luego se requiere colaboración bidireccional intensiva.

La elección definitiva debe hacerse antes de implementar, pero el dominio debería permanecer separado de los componentes visuales para poder probar reglas de movimiento, permisos y progreso sin navegador.

## 13. Alcance recomendado por fases

### Fase 1 — MVP usable

- Inicio y cierre de sesión para un propietario.
- Un tablero con creación y edición de listas.
- Creación, edición, movimiento, reordenamiento, completado y archivo de tarjetas.
- Detalle con título, descripción, fecha, etiquetas y un checklist.
- Persistencia en base de datos.
- Diseño responsive básico.
- Navegación por teclado y alternativa al drag and drop.
- Actividad esencial.
- Pruebas y despliegue seguro con HTTPS.

### Fase 2 — Colaboración

- Miembros y roles.
- Comentarios.
- Varios checklists.
- Adjuntos y portadas.
- Búsqueda y filtros.
- Archivo y restauración completos.
- Actualizaciones en tiempo real.

### Fase 3 — Agentes y automatización

- Miembros de tipo agente.
- API o webhooks de alcance limitado.
- Ejecuciones con estados, reintentos e idempotencia.
- Reglas automáticas y recordatorios.
- Notificaciones.
- Plantillas.

### Fuera del alcance inicial

- Reproducir Power-Ups de Trello.
- Marketplace de integraciones.
- Automatizador visual completo.
- Planificador/calendario avanzado.
- Bandeja de entrada multicanal.
- Copia exacta de la interfaz, marca, textos o recursos de Trello.

## 14. Criterios de aceptación del MVP

1. Un usuario autenticado puede abrir un tablero privado y un usuario no autorizado no puede leerlo mediante UI ni API.
2. El usuario puede crear, renombrar, ordenar y archivar listas.
3. El usuario puede crear una tarjeta en cualquier lista y verla sin recargar la página.
4. Puede reordenar una tarjeta dentro de su lista y moverla a otra; el orden persiste tras recargar.
5. Puede hacer lo mismo sin usar mouse mediante una acción accesible.
6. Al abrir una tarjeta, la URL cambia y el detalle puede abrirse directamente mediante esa URL.
7. Puede editar título, descripción, etiquetas y vencimiento.
8. Puede añadir tres elementos de checklist, completar uno y ver `1/3` y 33% aproximadamente.
9. Una tarjeta con vencimiento próximo o vencido muestra un estado textual y visual correcto en la zona `America/Santiago`.
10. Completar una tarjeta no la elimina ni la archiva.
11. Cada creación, movimiento, edición relevante, completado y archivo produce un evento de actividad con actor y fecha.
12. Si falla el guardado de un movimiento optimista, la tarjeta vuelve a su posición anterior y el usuario recibe un mensaje.
13. Dos actualizaciones con la misma versión antigua no se sobrescriben silenciosamente.
14. El tablero funciona a 360 px y en escritorio, sin perder acceso a columnas o acciones.
15. Las operaciones críticas de dominio y autorización tienen pruebas automatizadas.

## 15. Estrategia de pruebas

- Unitarias: cálculo de progreso, estado de vencimiento, claves de orden, permisos y transiciones de agente.
- Integración: creación y movimiento atómico, archivo/restauración, eventos de actividad y conflictos de versión.
- Componentes: formularios, menús, modal, etiquetas, checklist y estados de error.
- End-to-end: autenticación, crear lista/tarjeta, mover, editar detalle, completar, filtrar, archivar y restaurar.
- Accesibilidad: axe u otra herramienta automática más pruebas manuales de teclado, foco y lector de pantalla.
- Seguridad: autorización horizontal, CSRF, XSS mediante Markdown, subida de archivos y enumeración de identificadores.
- Rendimiento: tablero con cientos y luego miles de tarjetas.

## 16. Decisiones pendientes antes de comenzar

1. Confirmar si la primera versión será estrictamente personal o multiusuario.
2. Elegir stack y plataforma de despliegue disponibles para `kanban.maurocastro.cl`.
3. Definir si el dominio usará base de datos y almacenamiento propios o servicios administrados.
4. Decidir si las columnas representan etapas, agentes o ambos; se recomienda separar `lista` de `asignado a`.
5. Definir qué agente o sistema podrá consumir la API en la Fase 3.
6. Acordar límite de archivos, retención y política de copias de seguridad.
7. Definir si el MVP necesita importar las seis tarjetas existentes o solo replicar la funcionalidad.
8. Confirmar identidad visual propia: nombre del producto, colores, fondo e iconografía.

## 17. Conclusión

El núcleo útil del tablero H-L no es la cantidad de funciones de Trello, sino una superficie horizontal de trabajo donde las tarjetas se mueven entre listas de forma rápida, conservan contexto detallado y dejan un historial. Para `kanban.maurocastro.cl`, la primera versión debe concentrarse en esa experiencia, en persistencia fiable y en permisos correctos. La integración con agentes debe construirse después sobre identidades, estados y eventos explícitos, evitando convertir los nombres de columnas en una lógica rígida difícil de evolucionar.
