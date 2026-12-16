# Chat del tablero

Abre **Chat** junto a Historial. El panel conserva hasta 80 mensajes en memoria mientras sigues en el tablero. Al recargar o salir se descartan. La conversación es privada de esa pestaña.

- Escribe una nota sin mención para dejarla sin respuesta.
- Pulsa los nombres para mencionar a uno o varios agentes asignados. Por ejemplo, `@claude @iamiko ¿qué vence mañana?`.
- Usa `@claude fecha Checkr | 2026-12-18`, `@claude mueve Checkr | Etapa final`, `@claude completa Checkr` o `@claude reabre Checkr`. Reemplaza el nombre por un agente del tablero y usa un fragmento único del título. Revisa la vista previa y pulsa **Aplicar cambio**. El historial registra el agente y el ID del solicitante.
- La consulta local resume pendientes, atrasos, carga por lista y últimas fechas de actividad. Las fechas usan America/Santiago. El texto de una tarjeta puede contener fechas distintas del vencimiento registrado.

## Gmail

Habilita Gmail API en el proyecto de Google OAuth de Kanban y permite el alcance `https://www.googleapis.com/auth/gmail.readonly`. Configura NEXTAUTH_SECRET y NEXTAUTH_URL en el servidor. Pide `@claude revisa mi correo`, pulsa **Conectar Gmail** y da consentimiento. Al regresar, vuelve a abrir Chat y activa los avisos. Cada sesión de Google requiere su propia autorización.

La revisión automática es opcional. Se ejecuta al activarla y cada cinco minutos mientras el tablero siga cargado, incluso al ocultar el panel. Un punto en Chat indica novedades. Los navegadores pueden pausar las pestañas inactivas. La búsqueda considera hasta 100 términos extraídos de títulos pendientes y hasta 15 correos de siete días. Compara asuntos y remitentes. Puede haber coincidencias falsas u omisiones. El correo no se envía al modelo ni produce cambios en tarjetas.

## Modelos opcionales

Las claves de la API Kanban solo permiten acceder al tablero. Para respuestas generativas configura por ID de usuario del agente las variables de servidor `CHAT_AGENT_<ID>_URL` (endpoint completo compatible con Chat Completions), `CHAT_AGENT_<ID>_MODEL` y, si requiere autenticación, `CHAT_AGENT_<ID>_KEY`. Reinicia la aplicación.

Usa proveedores autorizados para los datos del tablero. Cada consulta envía la pregunta actual, listas, títulos, extractos de descripciones, fechas, actividad, campos y checklist. El modelo solo genera texto. Si falta configuración o falla la petición, la respuesta se identifica como consulta local.

Pruebas con Node 24 mediante `node --test tests/chat.mjs`.
