import Link from "next/link";

export const metadata = { title: "Términos de uso | Mi Kanban" };

export default function Terms() {
  return (
    <main
      style={{
        maxWidth: 760,
        margin: "auto",
        padding: "3rem 1.5rem",
        lineHeight: 1.65,
      }}
    >
      <Link href="/login">← Mi Kanban</Link>
      <h1>Términos de uso</h1>
      <p>
        Mi Kanban permite a usuarios autorizados organizar tareas, compartir
        tableros y consultar agentes. Utiliza tu propia cuenta y comparte
        únicamente información que tengas permiso para comunicar a los miembros
        y agentes del tablero.
      </p>
      <h2>Conexiones y agentes</h2>
      <p>
        Las conexiones de Gmail y Google Calendar son opcionales. Puedes
        retirarlas desde tu cuenta de Google. Antes de enviar datos a un agente,
        revisa qué información puede recibir el proveedor de IA y quién tiene
        acceso al tablero.
      </p>
      <p>
        Las respuestas automáticas pueden contener errores. Verifica las fechas,
        los destinatarios y el contenido antes de delegar una tarea o aplicar
        cambios. Para incidencias de acceso, contacta al administrador del
        tablero.
      </p>
      <Link href="/privacidad">Política de privacidad</Link>
    </main>
  );
}
