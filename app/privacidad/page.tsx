import Link from "next/link";

export const metadata = { title: "Política de privacidad | Mi Kanban" };

export default function Privacy() {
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
      <h1>Política de privacidad</h1>
      <p>
        Mi Kanban organiza tareas y conversaciones de equipo. Al iniciar sesión
        con Google guardamos tu identificador, nombre, correo, foto de perfil y
        último acceso para identificar tu cuenta y gestionar los permisos de los
        tableros.
      </p>
      <h2>Conexiones opcionales de Google</h2>
      <p>
        Gmail permite buscar mensajes, revisar invitaciones y actualizar
        tarjetas cuando delegas esa tarea. Procesamos remitentes, asuntos,
        fechas, identificadores y contenido relevante. Para responder a
        consultas de correo, el proveedor de IA configurado puede recibir
        extractos y contexto del tablero. Las actualizaciones pueden guardar el
        identificador del mensaje, el resultado y datos de la consulta en el
        historial.
      </p>
      <p>
        Calendar permite leer eventos del calendario principal y calcular
        horarios, cruces y recordatorios. La agenda se calcula en el servidor.
        Estas conexiones son de solo lectura y se utilizan desde el chat
        privado.
      </p>
      <h2>Visibilidad y conservación</h2>
      <p>
        Las credenciales de Google se mantienen en la sesión cifrada. El chat
        privado se guarda en el servidor por cuenta y tablero. El contenido que
        publicas en un tablero o guardas en una tarjeta puede quedar visible
        para sus miembros y agentes autorizados. Los registros de cuenta, tareas
        e historial permanecen en la base de datos hasta su eliminación.
      </p>
      <h2>Control de tus datos</h2>
      <p>
        Puedes cerrar sesión y{" "}
        <a href="https://myaccount.google.com/connections">
          revocar el acceso en Google
        </a>
        . Esto no borra los datos que ya se guardaron en el tablero. Para
        solicitar acceso, corrección o eliminación, contacta al administrador
        que te invitó a Mi Kanban.
      </p>
      <Link href="/terminos">Términos de uso</Link>
    </main>
  );
}
