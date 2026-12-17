import s from "./chat.module.css";

const format = new Intl.DateTimeFormat("es-CL", {
  timeZone: "America/Santiago",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function MessageTime({ at }: { at: number }) {
  return (
    <time
      className={s.timestamp}
      dateTime={new Date(at).toISOString()}
      title="Hora de Santiago"
    >
      {format.format(at)}
    </time>
  );
}
