# Mi Kanban

Aplicación Kanban privada inspirada en los flujos de Trello. Está construida como un monolito web pequeño: Next.js sirve la interfaz, ejecuta la lógica de aplicación y accede directamente a MySQL. El objetivo actual es una experiencia rápida para un propietario único, dejando preparado el modelo relacional para colaboración humana y agentes.

- Producción: <https://kanban.maurocastro.cl>
- Demo: <https://kanban.maurocastro.cl/boards/demo-lanzamiento-saas>
- Runtime: Node.js 20
- Idioma de interfaz y documentación: español

## Estado funcional

Implementado:

- Google OAuth con allowlist de correos.
- Dashboard, favoritos, actividad reciente y creación de tableros.
- Creación, edición, ordenamiento y archivo lógico de listas y tarjetas.
- Drag and drop entre listas con previsualización del destino.
- Markdown, fechas, recordatorios, etiquetas, miembros y campos personalizados.
- Checklists, portadas, adjuntos privados y enlaces externos.
- Comentarios, reacciones e historial automático de cambios.
- Invitaciones por enlace con vencimiento, aceptación mediante Google y roles editor/lector.
- Build standalone y despliegue automático a cPanel por FTPS.

Límites actuales:

- La autorización efectiva sigue siendo `owner_id`; los roles multiusuario existen en el esquema, pero aún no gobiernan todas las operaciones.
- No hay colaboración en tiempo real, notificaciones, restauración desde archivo ni ejecución automática de agentes.
- El drag and drop usa eventos HTML nativos. Existe un selector alternativo para mover tarjetas, pero el soporte táctil/teclado puede mejorar.
- No existe suite automatizada. La barrera actual es ESLint + TypeScript durante `next build`.

## Stack

| Área | Tecnología | Decisión |
|---|---|---|
| Lenguaje | TypeScript 5.9, modo `strict` | Un lenguaje para UI y servidor |
| Framework | Next.js 16.5, App Router | Server Components, Route Handlers y Server Actions |
| UI | React 19.3 | Estado local solo en superficies interactivas |
| Estilos | CSS global + CSS Modules | Sin framework CSS ni sistema externo de componentes |
| Iconos | Lucide React | Iconografía SVG consistente |
| Markdown | react-markdown | Render declarativo de descripciones |
| Persistencia | MySQL 8 + mysql2/promise | SQL explícito, transacciones e integridad referencial |
| Autenticación | NextAuth 4, Google, JWT | No se almacenan contraseñas locales |
| Calidad | ESLint 9 + TypeScript | Lint y build bloquean el despliegue |
| Hosting | Next standalone + cPanel | Artefacto Node desplegado por FTPS |

No hay ORM, gestor de estado global ni REST genérico. Es intencional: el dominio aún es pequeño y las Server Actions mantienen las mutaciones cerca de sus invariantes y transacciones.

## Arquitectura

```text
Navegador
  ├─ Server Components ─── lectura inicial y autorización
  ├─ Client Components ─── interacción, formularios y drag/drop
  └─ Server Actions/Routes ─ transacciones y archivos privados
                              │
                              ▼
                           MySQL 8
```

### Paradigmas

1. **Server-first**. Las páginas obtienen sesión y datos en servidor. Solo el tablero, detalle y dashboard necesitan `"use client"`.
2. **Monolito modular**. UI, aplicación y persistencia comparten despliegue, separados por módulos y no por servicios de red artificiales.
3. **Mutaciones transaccionales**. `app/boards/actions.ts` bloquea el tablero con `FOR UPDATE`, valida pertenencia, modifica posiciones, registra actividad y confirma todo en una transacción.
4. **Estado canónico en servidor**. Después de una mutación, el servidor devuelve las listas completas y React reemplaza el estado local. El preview del drag no escribe hasta el `drop`.
5. **Relacional + documento**. Entidades, pertenencia, orden y archivos usan tablas normalizadas; la configuración variable de una tarjeta vive en `card_detail.data` como JSON.
6. **Soft delete**. Tableros, listas y tarjetas usan `archived_at`; archivar no elimina físicamente contenido.
7. **Eventos derivados**. `lib/card-events.ts` compara estado anterior y posterior para crear entradas legibles en `card_activity`.
8. **Seguridad por consulta**. Las lecturas de tablero y archivos incluyen propietario y estado activo; los adjuntos no tienen URL pública directa.

### Flujo de escritura

```text
Evento UI
  → Server Action change(slug, command)
  → owner() valida sesión y usuario activo
  → BEGIN + readBoard(..., FOR UPDATE)
  → validación de comando y pertenencia
  → escritura de entidad, detalle y actividad
  → compactación de posiciones
  → COMMIT
  → retorno del tablero actualizado
  → React reemplaza estado local
```

Los comandos actuales son `list`, `save`, `move` y `archive`. No escriba tablas del dominio directamente desde componentes nuevos: extienda esta frontera o extraiga un servicio de aplicación cuando su tamaño lo justifique.

## Modelo de datos

Las migraciones viven en `database/migrations` y se aplican en orden.

| Tabla | Responsabilidad |
|---|---|
| `users` | Identidad Google, perfil, rol global y estado |
| `workspaces` | Contenedor propietario de tableros |
| `workspace_members` | Membresía `owner/admin/member` |
| `boards` | Slug, visibilidad, fondo, plantilla y archivo lógico |
| `board_members` | Rol `owner/editor/viewer` y tipo `human/agent` |
| `board_stars` | Favoritos y orden por usuario |
| `board_visits` | Última visita y contador |
| `board_lists` | Columnas ordenadas |
| `cards` | Contenido principal, orden, vencimiento y completado |
| `card_detail` | JSON con etiquetas, miembros, checklists, portada, enlaces y campos |
| `card_activity` | Eventos y comentarios cronológicos |
| `card_files` | Adjuntos binarios privados |
| `card_reactions` | Reacciones a comentarios |
| `card_visits` | Última visita de una tarjeta por usuario |
| `card_dependencies` | Dependencias fin→inicio de la vista Gantt |
| `board_shares` | Hash del link público de solo lectura (`/share/<token>`) |

```text
users 1──N workspaces 1──N boards 1──N board_lists 1──N cards
  │                           │                         │
  ├──N workspace_members─────┘                         ├──1 card_detail
  ├──N board_members────────boards                     ├──N card_activity
  ├──N board_stars──────────boards                     ├──N card_files
  ├──N board_visits─────────boards                     └──N card_visits
  └──N card_reactions───────card_activity
```

### JSON de detalle

```ts
type Detail = {
  start?: string;
  reminder?: -1 | 0 | 10 | 60 | 1440;
  fields?: { name: string; value: string }[];
  captions?: Record<string, string>;
  image?: string;
  full?: boolean;
  accessible?: boolean;
  labels: number[];       // índices 0..9
  cover: number;          // -1 o índice 0..9
  time: string;
  members: number[];      // user IDs del tablero
  links: string[];
  checks: {
    name: string;
    items: { text: string; done: boolean }[];
  }[];
};
```

Este JSON permite evolucionar detalles sin multiplicar tablas prematuramente. No debe contener secretos: la acción valida tipos, miembros, URLs, rangos y un máximo serializado de 50 KB.

### Orden y concurrencia

- `board_lists.position` ordena columnas.
- `cards.position` ordena tarjetas dentro de su lista.
- Mover o archivar compacta las posiciones a enteros consecutivos.
- El lock del tablero serializa mutaciones concurrentes dentro del agregado.
- Para tableros masivos convendrá migrar a claves fraccionarias y control de versión.

## Estructura

```text
app/
├── api/auth/[...nextauth]/   # Handler de NextAuth
├── api/files/[id]/           # Descarga autorizada de adjuntos
├── boards/
│   ├── actions.ts            # Frontera transaccional
│   ├── boards-dashboard.tsx  # Dashboard cliente
│   └── [boardId]/
│       ├── page.tsx          # Carga server-side
│       ├── board.tsx         # Lienzo y drag/drop
│       └── detail.tsx        # Detalle de tarjeta
├── login/                    # Autenticación
└── members|settings|templates/ # Superficies parciales
lib/
├── auth.ts                   # Google/NextAuth
├── board.ts                  # Tipos, owner() y lectura del agregado
├── card-events.ts            # Diferencias → actividad
├── db.ts                     # Pool MySQL singleton
└── session.ts                # Lectura segura de sesión
database/
├── migrations/001..012       # Esquema incremental
└── setup.mjs                 # Bootstrap inicial
.github/workflows/
└── deploy-production.yml     # CI/CD
app.js / server.mjs           # Entradas de cPanel
```

## Desarrollo local

### Requisitos

- Node.js 20.20 o compatible.
- npm y MySQL 8 accesible.
- Cliente OAuth de Google.

```bash
git clone https://github.com/Maurog-castros/kanban.maurocastro.cl.git
cd kanban.maurocastro.cl
npm ci
cp .env.example .env
```

En PowerShell: `Copy-Item .env.example .env`.

Variables requeridas:

```env
DBNAME=nombre_base
DBUSER=usuario
DBPASS=secreto
IPDB=host_mysql
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=secreto_aleatorio_largo
GOOGLE_CLIENT_ID=id_google
GOOGLE_CLIENT_SECRET=secreto_google
ALLOWED_GOOGLE_EMAILS=dev@example.com,otro@example.com
```

`ALLOWED_GOOGLE_EMAILS` es una lista separada por comas. Una lista vacía deniega todos los accesos. Para desarrollo agregue `http://localhost:3000/api/auth/callback/google` como redirect URI autorizado.

### Base de datos

```bash
mysql -h "$IPDB" -u "$DBUSER" -p "$DBNAME" < database/migrations/001_create_users.sql
mysql -h "$IPDB" -u "$DBUSER" -p "$DBNAME" < database/migrations/002_create_board_dashboard.sql
mysql -h "$IPDB" -u "$DBUSER" -p "$DBNAME" < database/migrations/003_board.sql
mysql -h "$IPDB" -u "$DBUSER" -p "$DBNAME" < database/migrations/004_card_detail.sql
mysql -h "$IPDB" -u "$DBUSER" -p "$DBNAME" < database/migrations/005_card_media.sql
mysql -h "$IPDB" -u "$DBUSER" -p "$DBNAME" < database/migrations/006_card_visits.sql
mysql -h "$IPDB" -u "$DBUSER" -p "$DBNAME" < database/migrations/007_board_invitations.sql
mysql -h "$IPDB" -u "$DBUSER" -p "$DBNAME" < database/migrations/008_workspace_settings.sql
mysql -h "$IPDB" -u "$DBUSER" -p "$DBNAME" < database/migrations/009_agents.sql
mysql -h "$IPDB" -u "$DBUSER" -p "$DBNAME" < database/migrations/010_card_start_date.sql
mysql -h "$IPDB" -u "$DBUSER" -p "$DBNAME" < database/migrations/011_card_dependencies.sql
mysql -h "$IPDB" -u "$DBUSER" -p "$DBNAME" < database/migrations/012_board_shares.sql
```

Después del primer login, `database/setup.mjs` puede crear el workspace y tableros iniciales:

```bash
node database/setup.mjs
```

`setup.mjs` no es un migrador general: solo inicializa datos cuando el propietario aún no tiene workspace.

### Comandos

```bash
npm run dev      # http://localhost:3000
npm run lint     # ESLint
npm run build    # TypeScript + build de producción
npm run start    # requiere build standalone previo
```

Antes de un PR ejecute `npm run lint` y `npm run build`.

## Convenciones

- Mantenga páginas como Server Components salvo que necesiten estado, efectos o eventos del navegador.
- Autorice en servidor; ocultar controles no constituye seguridad.
- Use parámetros SQL, nunca interpolación de entrada del usuario.
- Envuelva escrituras de varias tablas en una transacción con rollback.
- Mantenga `cards`, `card_detail` y `card_activity` consistentes en el mismo commit transaccional.
- Archive con `archived_at`; no agregue borrado físico sin recuperación.
- No guarde tokens, prompts sensibles ni credenciales en tarjetas o comentarios.
- Si amplía `Detail`, actualice tipo, validación, eventos y este README.
- Numere nuevas migraciones incrementalmente y hágalas idempotentes cuando sea viable.
- Preserve Node 20 y el output standalone.

## Seguridad

- Google OAuth y sesión JWT de NextAuth.
- Correo verificado y allowlist obligatoria.
- `owner()` exige sesión y usuario activo.
- Consultas del dominio restringidas actualmente por `boards.owner_id`.
- Adjuntos autorizados contra tablero, lista y tarjeta activos.
- Archivos con `private, no-store`, `nosniff` y CSP sandbox.
- Upload máximo de 850 KB; JPG, PNG y WebP pueden ser portada.
- `.env`, logs, builds y artefactos TypeScript no entran a Git.
- CI elimina `.env*` antes del despliegue.

El esquema de roles no equivale a autorización multiusuario terminada. Antes de habilitar invitados, centralice políticas de membresía y rol.

## Despliegue

Cada push a `main` ejecuta `.github/workflows/deploy-production.yml`:

1. Checkout exacto del commit.
2. Node.js 20.20.2 y `npm ci`.
3. Lint y build standalone.
4. Empaquetado de servidor y assets.
5. Exclusión verificada de archivos de entorno.
6. Escritura de `deploy-revision.txt` y señal de reinicio.
7. Sincronización FTPS a cPanel.

Secrets del environment `production`:

```text
FTPS_SERVER
FTPS_USERNAME
FTPS_PASSWORD
FTPS_SERVER_DIR
```

El workflow admite `dry_run` manual y no usa limpieza destructiva. `server.mjs` importa el `server.js` generado por Next.js; `app.js` es el wrapper esperado por cPanel. No los elimine.

## Diagnóstico

| Síntoma | Comprobación |
|---|---|
| Redirección continua a `/login` | `NEXTAUTH_URL`, `NEXTAUTH_SECRET`, cookie y correo permitido |
| `AccessDenied` | correo verificado y presente en `ALLOWED_GOOGLE_EMAILS` |
| `Missing required database setting` | `IPDB`, `DBUSER`, `DBPASS`, `DBNAME` |
| Tablero 404 | propietario, slug y `archived_at IS NULL` |
| Adjunto 404 | sesión, propietario y entidades activas |
| Orden inconsistente | posiciones y uso de `change()` |
| Producción no cambia | GitHub Actions, `deploy-revision.txt` y reinicio de cPanel |

## Fuentes de verdad

- `analisis.trello.md`: requerimientos de producto.
- `database/migrations`: esquema.
- `app/boards/actions.ts`: mutaciones.
- `lib/board.ts`: tipos y lectura del tablero.
- `.github/workflows/deploy-production.yml`: despliegue.

## Licencia

Repositorio privado. Todos los derechos reservados.
