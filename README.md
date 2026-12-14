# Mi Kanban 🚀

> **Plataforma de gestión de trabajo colaborativo inspirada en Trello**

[![Next.js](https://img.shields.io/badge/Next.js-16.5.1-000.svg?style=flat&logo=next.js)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19.3.1-61DAFB.svg?style=flat&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6.svg?style=flat&logo=typescript)](https://www.typescriptlang.org/)
[![MySQL](https://img.shields.io/badge/MySQL-8.0-4479A1.svg?style=flat&logo=mysql)](https://www.mysql.com/)
[![NextAuth](https://img.shields.io/badge/NextAuth-4.24.15-3B82F6.svg?style=flat)](https://next-auth.js.org/)

---

## 📋 Descripción

**Mi Kanban** es una aplicación web moderna de gestión de proyectos con enfoque en colaboración entre humanos e IA. Permite organizar tareas en tableros personalizables, gestionar miembros y seguir el progreso de proyectos complejos.

### ✨ Características Principales

- 🔐 **Autenticación con Google OAuth** - Acceso seguro mediante cuentas de Google
- 🎨 **Diseño Profesional** - UI/UX moderna con diseño responsive y accesible
- 📊 **Dashboard de Tableros** - Vista central con tarjetas de proyectos
- ⭐ **Sistema de Favoritos** - Marcar tableros importantes
- 🔍 **Búsqueda en Tiempo Real** - Filtrado instantáneo de tableros
- 🎯 **Paletas de Colores** - Personalización visual por tablero
- 📱 **Responsive Design** - Experiencia óptima en móvil, tablet y escritorio
- 🌐 **Multi-usuario** - Gestión de roles y permisos (Owner, Admin, Member)
- 🗄️ **Persistencia MySQL** - Base de datos relacional con esquema normalizado

---

## 🏗️ Arquitectura Técnica

### Stack Tecnológico

| Capa | Tecnología | Versión |
|------|------------|---------|
| **Frontend** | Next.js 16 (App Router) | 16.5.1 |
| **UI Framework** | React 19 | 19.3.1 |
| **Lenguaje** | TypeScript | 5.9 |
| **Estilos** | CSS Modules + Custom Properties | Nativo |
| **Backend** | Next.js API Routes | 16.5.1 |
| **Base de Datos** | MySQL 8.0 | 3.26.6 (mysql2) |
| **Autenticación** | NextAuth.js | 4.24.15 |
| **Validación** | ESLint | 9.x |

### Patrones de Diseño

- **Server Components** - Rendimiento optimizado con renderizado en servidor
- **Client Components** - Interactividad donde es necesaria
- **CSS Modules** - Scoped styling sin conflictos
- **Design Tokens** - Sistema de diseño con variables CSS
- **JWT Strategy** - Sessions sin cookies persistentes

---

## 🗄️ Esquema de Base de Datos

### Tablas Principales

```sql
┌─────────────────────┬────────────────────────────────────────────────────┐
│ Tabla              │ Propósito                                          │
├─────────────────────┼────────────────────────────────────────────────────┤
│ users              │ Usuarios con OAuth Google                          │
│ workspaces         │ Espacios de trabajo organizados                    │
│ workspace_members  │ Relación usuario-espacio con roles                 │
│ boards             │ Tableros Kanban con configuración visual           │
│ board_members      │ Miembros del tablero (humanos/agentes)             │
│ board_stars        │ Favoritos de usuarios                              │
│ board_visits       │ Tracking de visitas/analytics                      │
└─────────────────────┴────────────────────────────────────────────────────┘
```

### Relaciones Clave

- **Workspace → Boards**: 1:N (un espacio tiene múltiples tableros)
- **User → Workspace Members**: N:M con roles (owner/admin/member)
- **Board → Board Members**: N:M con roles (owner/editor/viewer)
- **Board → Board Stars**: 1:N (favoritos por usuario)

---

## 🚀 Instalación y Configuración

### Prerrequisitos

- Node.js 20.x o superior
- MySQL 8.0+
- Cuenta de Google con OAuth habilitado
- Acceso FTPS para despliegue (cPanel)

### Paso 1: Clonar el Repositorio

```bash
git clone https://github.com/Maurog-castros/kanban.maurocastro.cl.git
cd kanban.maurocastro.cl
```

### Paso 2: Instalar Dependencias

```bash
npm ci
```

### Paso 3: Configurar Variables de Entorno

Copiar el archivo de ejemplo y completar con tus credenciales:

```bash
cp .env.example .env
```

**Variables necesarias:**

```env
# Base de Datos MySQL
DBNAME=tu_base_de_datos
DBUSER=usuario_mysql
DBPASS=password_seguro
IPDB=host_del_servidor

# NextAuth
NEXTAUTH_URL=https://tu-dominio.com
NEXTAUTH_SECRET=genera_un_secreto_aleatorio

# Google OAuth
GOOGLE_CLIENT_ID=tu_client_id
GOOGLE_CLIENT_SECRET=tu_client_secret

# Control de Acceso
ALLOWED_GOOGLE_EMAILS=usuario1@dominio.com,usuario2@dominio.com
```

> 💡 **Generar NEXTAUTH_SECRET**: `openssl rand -base64 32`

### Paso 4: Configurar OAuth de Google

1. Ir a [Google Cloud Console](https://console.cloud.google.com/)
2. Crear proyecto nuevo o seleccionar existente
3. Habilitar **Google+ API**
4. Crear credenciales OAuth 2.0
5. Configurar URI de redirección: `https://tu-dominio.com/api/auth/callback/google`
6. Copiar Client ID y Client Secret en `.env`

### Paso 5: Ejecutar Migrations de Base de Datos

```bash
# Conectar a MySQL y ejecutar scripts de migración
mysql -u DBUSER -p DBNAME < database/migrations/001_create_users.sql
mysql -u DBUSER -p DBNAME < database/migrations/002_create_board_dashboard.sql
```

### Paso 6: Iniciar Servidor de Desarrollo

```bash
npm run dev
```

La aplicación estará disponible en `http://localhost:3000`

---

## 📂 Estructura del Proyecto

```
kanban.maurocastro.cl/
├── app/                          # Next.js App Router
│   ├── api/                      # API Routes
│   │   └── auth/
│   │       └── [...nextauth]/    # NextAuth catch-all handler
│   ├── boards/                   # Dashboard de tableros
│   │   ├── page.tsx              # Página principal de boards
│   │   └── boards-dashboard.tsx  # Componente dashboard
│   ├── login/                    # Página de autenticación
│   │   ├── page.tsx              # Login UI
│   │   └── google-sign-in.tsx    # Botón Google OAuth
│   ├── layout.tsx                # Root layout
│   └── globals.css               # Estilos globales
├── app.js                        # Entry point para cPanel
├── server.mjs                    # Standalone server wrapper
├── database/                     # Scripts de base de datos
│   └── migrations/
│       ├── 001_create_users.sql
│       └── 002_create_board_dashboard.sql
├── lib/                          # Utilidades
│   ├── auth.ts                   # NextAuth configuration
│   ├── db.ts                     # MySQL connection pool
│   └── session.ts                # Session helpers
├── .github/
│   └── workflows/
│       └── deploy-production.yml # CI/CD pipeline FTPS
├── .env.example                  # Plantilla de variables
├── next.config.mjs               # Configuración Next.js
├── package.json                  # Dependencias y scripts
└── tsconfig.json                 # Configuración TypeScript
```

---

## 🎨 Sistema de Diseño

### Paleta de Colores

```css
--ink: #1e293b          /* Texto principal */
--blue: #2882f1         /* Acentos primarios */
--navy: #0f172a         /* Fondos oscuros */
--muted: #64748b        /* Texto secundario */
--line: #e2e8f0         /* Bordes y separadores */
--bg: #f8fafc           /* Fondo general */
```

### Paletas de Tableros

- **Violet** - `linear-gradient(135deg, #7c3aed, #4c1d95)`
- **Ocean** - `linear-gradient(135deg, #0ea5e9, #0c4a6e)`
- **Sunset** - `linear-gradient(135deg, #fb923c, #7c2d12)`
- **Mint** - `linear-gradient(135deg, #10b981, #064e3b)`

---

## 🔄 Scripts Disponibles

```bash
# Desarrollo
npm run dev          # Iniciar servidor de desarrollo (Next.js)

# Producción
npm run build        # Compilar para producción
npm run start        # Iniciar servidor standalone (cPanel)
npm run lint         # Validar código con ESLint
```

---

## 🌐 Despliegue

### Producción en cPanel (FTPS)

El proyecto incluye un workflow de GitHub Actions para despliegue automático:

**.github/workflows/deploy-production.yml**

#### Requisitos de Configuración

1. **Secrets de GitHub** (Repository Settings → Secrets and variables):

```
FTPS_SERVER=ftps://tu-servidor.com
FTPS_USERNAME=usuario_ftp
FTPS_PASSWORD=password_ftp
FTPS_SERVER_DIR=/ruta/destino
```

2. **Build Configuration**:

```javascript
// next.config.mjs
const nextConfig = {
  output: "standalone",  // Genera servidor optimizado
};
```

#### Proceso de Despliegue

```mermaid
graph LR
    A[Push a main] --> B[GitHub Actions]
    B --> C[Install Dependencies]
    C --> D[Run Lint]
    D --> E[Build Standalone]
    E --> F[Package Files]
    F --> G[Upload via FTPS]
    G --> H[Deploy Complete]
```

#### Estructura de Despliegue

```
deploy/
├── .next/
│   └── standalone/     # Next.js server optimizado
├── public/             # Archivos estáticos
├── server.mjs          # Entry point cPanel
├── app.js              # Wrapper de errores
└── .next/static/       # Assets compilados
```

> ⚠️ **Nota**: El build genera `output/standalone` que incluye solo lo necesario para ejecutar la app, reduciendo tamaño de imagen Docker o servidor.

---

## 🔐 Seguridad

### Autenticación

- **OAuth 2.0** con Google Provider
- **JWT Strategy** sin cookies persistentes
- **Email Whitelist** mediante `ALLOWED_GOOGLE_EMAILS`
- **Server-side Validation** en cada request

### Protección de Datos

- **UTF8MB4** charset para soporte Unicode completo
- **Foreign Keys** con integridad referencial
- **Indexed Columns** para consultas optimizadas
- **Soft Deletes** con campos `archived_at`

### Buenas Prácticas

- Variables de entorno en `.env` (gitignored)
- Secrets en GitHub Actions (encrypted)
- HTTPS obligatorio en producción
- Content Security Policy recomendado

---

## 🧪 Pruebas

### Validación de Build

```bash
npm run build
```

### Linting

```bash
npm run lint
```

### Verificar Migrations

```bash
# Revisar estructura de tablas
mysql -u DBUSER -p DBNAME -e "SHOW TABLES;"
```

---

## 📈 Roadmap y Próximas Mejoras

### Fase 1: Core Kanban (En Desarrollo)
- [x] Autenticación Google OAuth
- [x] Dashboard de tableros
- [x] Diseño responsive
- [ ] API routes para CRUD de tableros
- [ ] Persistencia real de boards
- [ ] Drag & drop de tarjetas

### Fase 2: Gestión de Contenido
- [ ] Crear/editar listas dentro de tableros
- [ ] Crear/editar tarjetas (cards)
- [ ] Drag & drop entre columnas
- [ ] Etiquetas y etiquetas de color
- [ ] Adjuntos y archivos

### Fase 3: Colaboración
- [ ] Invitar miembros a tableros
- [ ] Comentarios en tarjetas
- [ ] Notificaciones en tiempo real
- [ ] Actividad y historial de cambios

### Fase 4: Agentes IA
- [ ] Integración con agentes externos
- [ ] Automatizaciones inteligentes
- [ ] Sugerencias contextuales
- [ ] Análisis de productividad

### Fase 5: Polish & Performance
- [ ] Optimización de imágenes
- [ ] Lazy loading de componentes
- [ ] PWA support
- [ ] Analytics y métricas

---

## 🤝 Contribuir

1. Fork el repositorio
2. Crea una rama para tu feature (`git checkout -b feature/AmazingFeature`)
3. Commit tus cambios (`git commit -m 'Add some AmazingFeature'`)
4. Push a la rama (`git push origin feature/AmazingFeature`)
5. Abre un Pull Request

---

## 📄 Licencia

Este proyecto es privado. Todos los derechos reservados.

---

## 📞 Soporte

- **Issues**: [GitHub Issues](https://github.com/Maurog-castros/kanban.maurocastro.cl/issues)
- **Email**: maurog.castros@gmail.com

---

## 🙏 Agradecimientos

- Inspirado en **Trello** para el flujo Kanban
- **Next.js** team por el framework excepcional
- **Vercel** por la infraestructura de despliegue
- **Google OAuth** para autenticación segura

---

**Hecho con ❤️ por [Mauro Castro](https://kanban.maurocastro.cl)**
