import { createHash } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";
import type { Agenda } from "./agenda";
import type { Lane } from "./board";
import { interviewTimes, timedCard } from "./interview-times";
import { mutate } from "./mutate";

export async function syncInterviews(
  c: PoolConnection,
  user: number,
  agent: number,
  slug: string,
  lists: Lane[],
  data: Agenda,
  request: string,
  confirmation?: string,
) {
  const { changes, skipped } = interviewTimes(data, lists, request);
  const notes = skipped.length ? "\nSin cambios\n" + skipped.join("\n") : "";
  if (!changes.length)
    return {
      text: "No hay horarios para actualizar el " + data.date + "." + notes,
    };
  const signature = createHash("sha256")
    .update(
      JSON.stringify([
        user,
        agent,
        slug,
        data.date,
        changes.map(({ card, list, time, eventId }) => [
          card.id,
          card.revision,
          list,
          card.detail?.time,
          time,
          eventId,
        ]),
      ]),
    )
    .digest("hex");
  const summary = changes
    .map(
      ({ card, time }) =>
        card.title + "\n" + (card.detail?.time || "Sin hora") + " → " + time,
    )
    .join("\n");
  const source = "Google Calendar · " + data.date + " · Santiago";
  if (confirmation === undefined)
    return {
      text: source + "\n" + summary + notes,
      preview: { calendar: signature },
    };
  if (confirmation !== signature)
    return {
      text: "Cambió la agenda o el tablero. Repite el pedido para revisar las horas.",
    };
  let updated = lists;
  for (const { card, list, time } of changes) {
    const result = await mutate(c, agent, slug, {
      type: "save",
      list,
      card: timedCard(card, time),
      detailSave: true,
      comment:
        "Hora de vencimiento actualizada desde Google Calendar · " +
        card.due +
        " " +
        time +
        " (Santiago) · solicitud #" +
        user,
    });
    updated = result.lists;
    if (
      updated.find((l) => l.id === list)?.cards.find((t) => t.id === card.id)
        ?.detail?.time !== time
    )
      throw Error("No se guardó la hora");
  }
  return {
    text: "Horarios actualizados · " + source + "\n" + summary + notes,
    lists: updated,
  };
}
