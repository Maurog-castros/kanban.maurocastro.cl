# Chat del tablero

Abre **Chat** junto a Historial. Pulsa el engranaje para elegir la conversación, configurar conexiones y avisos o borrar el historial. El borrado privado afecta solo a tu cuenta en ese tablero. Solo el propietario puede borrar el chat compartido para todos. Se pide confirmación antes de borrar.

- **Privado** se abre por defecto. Guarda la conversación en MySQL por usuario y tablero. Los últimos 80 mensajes se cargan al abrir. Pulsa **Ver mensajes anteriores** para consultar el resto. Las confirmaciones de edición pendientes son temporales. Las conexiones, avisos y comandos de edición pertenecen a este modo.
- **Tablero** guarda los mensajes en MySQL y los comparte con los miembros y agentes autorizados. Permite consultar páginas de 80 mensajes y consulta novedades cada 10 segundos mientras está abierto. Para pedir una respuesta escribe `@iamiko ¿Qué vence hoy?`. Solo se consultan datos del tablero. Los mensajes que escribas aquí, incluidos los datos que pegues manualmente, quedan visibles por API.

## Agenda privada

Habilita Google Calendar API en el proyecto OAuth de Kanban. En **Chat privado → Configuración → Conectar Google Calendar · lectura** autoriza `calendar.events.readonly`. El acceso está vinculado a la sesión de Google. Si vuelves a iniciar sesión y faltan permisos, reconecta la cuenta.

Pregunta «Revisa mi agenda de hoy» o «Compara mis reuniones del 2026-12-17 con las invitaciones de Gmail». Se consulta el calendario principal para un día de Santiago. La aplicación calcula horarios y cruces directamente, sin enviar los eventos al modelo. Excluye cancelaciones, invitaciones rechazadas y ubicaciones de trabajo. Separa eventos de día completo y omite los eventos marcados como libres al calcular cruces.

Se muestran posibles diferencias con tarjetas activas que vencen ese día. Si pides Gmail o invitaciones, se comparan hasta 15 asuntos de los últimos 30 días. Las coincidencias por palabras son orientativas. En Configuración puedes activar avisos dentro del panel durante los 15 minutos previos a cada evento del día. Se revisan cada minuto mientras el tablero esté abierto.

## Chat privado

- Todos los miembros pueden consultar a IAmiko en privado sin asignarlo al tablero. Cada cuenta conecta su propio Gmail. Para editar, tanto el miembro como el agente asignado necesitan permiso de edición. En el chat compartido solo responde si está asignado. Escribe @ y selecciona @iamiko con clic, Enter o Tab. Escape cierra el selector.
- Puedes preguntar directamente «¿Qué vence mañana?» sin usar una mención.
- Usa `fecha Checkr | 2026-12-18`, `mueve Checkr | Etapa final`, `completa Checkr` o `reabre Checkr`. Usa un fragmento único del título. Revisa la vista previa y pulsa **Aplicar cambio**. El historial registra el agente y el ID del solicitante.
- Ejemplos de preguntas son `¿En qué tarea debo enviar el CV en inglés?` y luego `¿quién me lo pidió?`. Se usan los últimos cuatro intercambios de ese agente en la pestaña.
- Los modelos pueden consultar datos en modo lectura. Las modificaciones solo pasan por los comandos y la confirmación del usuario. Ante una falla del proveedor, Sistema muestra el error y, si existe, una coincidencia textual local.

## Conexiones

Desde Chat → Configuración → Conexiones y avisos habilita las fuentes que necesites. El proveedor del agente recibe los extractos recuperados y las respuestas previas. Usa solo proveedores autorizados para esos datos. Cada consulta permite hasta dos búsquedas. No se envían las credenciales al modelo.

### Gmail

Activa Gmail API en el proyecto OAuth del servidor y permite `https://www.googleapis.com/auth/gmail.readonly`. Configura NEXTAUTH_SECRET y NEXTAUTH_URL. Pulsa Conectar Gmail y acepta el permiso de lectura. Al regresar, vuelve a abrir Chat. Ejemplo: `@iamiko busca en Gmail si Checkr pidió un CV en inglés`. El agente puede consultar hasta 15 asuntos, fechas y fragmentos por búsqueda. No descarga adjuntos ni envía mensajes.

Los avisos automáticos son independientes. Revisan asuntos y remitentes cada cinco minutos con el tablero abierto y usan hasta 100 palabras de títulos pendientes, hasta 15 mensajes y siete días. Pueden omitir mensajes o encontrar coincidencias falsas. Los avisos automáticos no invocan modelos.

### GitHub

Para repositorios públicos prueba `@iamiko busca en GitHub los últimos issues de repo:vercel/next.js`. Para privados, crea un token fine-grained en el enlace de Conexiones. Selecciona los repositorios necesarios, con permisos de lectura de Issues y Pull requests. Pega el token únicamente en el campo protegido y pulsa Conectar. La cookie cifrada HttpOnly dura ocho horas y está vinculada al usuario del tablero. Desconectar borra la cookie. Para revocar el token, usa GitHub. Se consultan hasta ocho issues o PR por búsqueda.

## Configuración de motores

Las claves kb_ autentican clientes de la API Kanban. Cada cuenta de agente tiene su propio ID. Configura en el servidor CHAT_AGENT_<ID>_URL con el endpoint completo compatible con Chat Completions y herramientas, CHAT_AGENT_<ID>_MODEL y CHAT_AGENT_<ID>_KEY con la clave del proveedor. Para Anthropic usa https://api.anthropic.com/v1/chat/completions y para IAmiko https://ia.iamiko.cl/v1/chat/completions. En OpenCode usa el proveedor y modelo del perfil elegido. Una sesión local del CLI de Codex no habilita acceso de servidor a la API de OpenAI.

En producción server.mjs también lee ~/.kanban-engines.json fuera del directorio público, con las mismas variables como propiedades de texto. El entorno tiene prioridad. Restringe los permisos a 600 y reinicia la aplicación tras modificarlo. Nunca agregues el archivo al repositorio.

Cada llamada usa el índice de listas y tarjetas, coincidencias de descripciones, campos, checklists y hasta 160 eventos recientes del tablero. El agente necesita membresía activa. El límite es de tres llamadas al modelo por pregunta. Cada respuesta generada indica su modelo.

Pruebas con Node 24 mediante `node --test tests/chat*.mjs`.

## Sincronizar horas de entrevistas

En el chat privado escribe «@iamiko actualiza la hora de las entrevistas en el tablero» y pulsa **Aplicar cambio**. Se usa hoy en Santiago, salvo que indiques otra fecha como 2026-12-17. IAmiko compara la empresa de cada tarjeta con los títulos de Calendar, muestra las horas propuestas y vuelve a consultar antes de guardar. Solo modifica la hora de vencimiento de tarjetas activas de ese día con coincidencia única. Sin evento confirmado, conserva la hora existente. El usuario y el agente necesitan permisos de edición.
