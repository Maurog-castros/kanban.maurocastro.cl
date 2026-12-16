# Chat del tablero

Abre **Chat** junto a Historial. El panel conserva hasta 80 mensajes en memoria mientras sigues en el tablero. Al recargar o salir se descartan. La conversación es privada de esa pestaña.

- Escribe una nota sin mención para dejarla sin respuesta.
- Pulsa los nombres para mencionar a uno o varios agentes asignados. Por ejemplo, `@claude @iamiko ¿qué vence mañana?`.
- Usa `@claude fecha Checkr | 2026-12-18`, `@claude mueve Checkr | Etapa final`, `@claude completa Checkr` o `@claude reabre Checkr`. Reemplaza el nombre por un agente del tablero y usa un fragmento único del título. Revisa la vista previa y pulsa **Aplicar cambio**. El historial registra el agente y el ID del solicitante.
- Ejemplos de preguntas son `@iamiko ¿En qué tarea debo enviar el CV en inglés?` y luego `@iamiko ¿quién me lo pidió?`. Se usan los últimos cuatro intercambios de ese agente en la pestaña. Los mensajes sin mención quedan fuera.
- Los modelos pueden consultar datos en modo lectura. Las modificaciones solo pasan por los comandos y la confirmación del usuario. Ante una falla del proveedor, Sistema muestra el error y, si existe, una coincidencia textual local.

## Conexiones

Desde Chat → Conexiones habilita las fuentes que necesites. El proveedor del agente recibe los extractos recuperados y las respuestas previas. Usa solo proveedores autorizados para esos datos. Cada consulta permite hasta dos búsquedas. No se envían las credenciales al modelo.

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
