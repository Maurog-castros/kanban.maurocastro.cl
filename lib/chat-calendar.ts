import { eventsFor, targetDay, contextFor } from "./agenda";
import { accessToken } from "./google-session";
import { checkMail } from "./chat-mail";
import type { Lane } from "./board";

export async function calendarAnswer(
  text: string,
  lists: Lane[],
  includeMail: boolean,
  reminder = false,
) {
  const date = targetDay(text);
  if (!date)
    return {
      system: true,
      text: "Indica un día con formato AAAA-MM-DD para consultar Calendar.",
    };
  try {
    const access = await accessToken("calendar");
    if (!access)
      return {
        system: true,
        text: "No pude verificar tu agenda. Abre Configuración y conecta Google Calendar en modo lectura.",
      };
    const data = await eventsFor(date, access);
    if (reminder) {
      const now = Date.now();
      return {
        text: data.timed
          .filter((e) => e.start > now && e.start - now <= 15 * 60000)
          .map((e) => e.line)
          .join("\n"),
      };
    }
    let subjects: string[] = [],
      notice = "";
    if (includeMail) {
      try {
        const mail = await checkMail(
          lists,
          "newer_than:30d {filename:ics subject:invitación subject:invitation subject:cancelada subject:actualizada}",
        );
        if (mail.connect)
          notice = "\nGmail sin conectar. No pude revisar invitaciones.";
        else {
          subjects = mail.items.map((m) => m.subject);
          notice =
            "\nGmail · " + subjects.length + " asuntos recientes revisados.";
        }
      } catch {
        notice = "\nNo pude consultar Gmail.";
      }
    }
    return { text: data.text + notice + contextFor(data, lists, subjects) };
  } catch (error) {
    const auth =
      error instanceof Error && ["401", "403"].includes(error.message);
    return {
      system: true,
      text:
        "No pude consultar Google Calendar. No verifiqué ningún horario. " +
        (auth
          ? "Revisa el permiso de lectura en Configuración."
          : "Intenta nuevamente."),
    };
  }
}
