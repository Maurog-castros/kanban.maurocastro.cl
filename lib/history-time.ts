const santiago = new Intl.DateTimeFormat("es-CL", {
  timeZone: "America/Santiago",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function historyTime(seconds: number) {
  return santiago.format(seconds * 1000);
}

export function clockWarning(serverMs: number, clientMs: number) {
  const delta = clientMs - serverMs;
  if (Math.abs(delta) < 5 * 60_000) return "";
  const minutes = Math.round(Math.abs(delta) / 60_000);
  const direction = delta < 0 ? "atrasado" : "adelantado";
  return `El reloj de tu equipo está ${direction} unos ${minutes} min respecto al servidor. Sincroniza la hora del equipo.`;
}
