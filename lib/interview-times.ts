import type { Lane, Card } from "./board";
import type { Agenda } from "./agenda";

const clean = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Santiago",
  hour: "2-digit",
  minute: "2-digit",
});

export function timeRequest(text: string) {
  const t = clean(text)
    .trim()
    .replace(/^@iamiko\s+/, "");
  return (
    /^(?:por favor[, ]+)?(?:actualiza|sincroniza|corrige|agrega|ajusta|cambia|completa|pon|asigna)\b/.test(
      t,
    ) &&
    /\b(?:horas?|horarios?)\b/.test(t) &&
    /\b(?:entrevistas?|reuniones?|agenda|calendar|calendario|tarjetas?|tareas?|tablero)\b/.test(
      t,
    )
  );
}

function tokens(text: string) {
  return clean(text).match(/[a-z0-9]+/g) || [];
}

function company(card: Card) {
  const field = card.detail?.fields?.find(
    (f) => clean(f.name.trim()) === "empresa",
  )?.value;
  const name = (field || card.title)
    .split(/\s*[·|:(–—]|\s+-\s+|\s+v[ií]a\s+/i)[0]
    .trim();
  const words = tokens(name);
  if (
    !words.some(
      (w) =>
        w.length >= 4 &&
        !/^(banco|empresa|cliente|reunion|entrevista|ingeniero|desarrollador|evaluacion|psicolaboral|meeting|tecnica|prueba|senior|software|final|equipo|proyecto|para|con|remota|presencial|devops)$/.test(
          w,
        ),
    )
  )
    return;
  return { name, phrase: " " + words.join(" ") + " " };
}

export function interviewTimes(data: Agenda, lists: Lane[], request: string) {
  const query = " " + tokens(request).join(" ") + " ";
  const candidates = lists.flatMap((list) =>
    list.cards.flatMap((card) => {
      if (
        card.completed ||
        card.due !== data.date ||
        /cerrad|rechazad|archivad|cancelad/.test(clean(list.title))
      )
        return [];
      const org = company(card);
      if (!org) return [];
      const events = data.timed.filter((event) =>
        (" " + tokens(event.title).join(" ") + " ").includes(org.phrase),
      );
      return [
        {
          card,
          list: list.id,
          org,
          events,
          interview: /entrevista|reunion|evaluacion|psicolaboral/.test(
            clean(list.title + " " + card.title),
          ),
        },
      ];
    }),
  );
  const named = candidates.filter(
    (x) =>
      query.includes(x.org.phrase) ||
      tokens(x.org.name).some(
        (w) => w.length >= 4 && w !== "banco" && query.includes(" " + w + " "),
      ),
  );
  const selected = named.length ? named : candidates.filter((x) => x.interview);
  const skipped: string[] = [];
  const changes = selected.flatMap(({ card, list, events, org }) => {
    const event = events[0];
    if (
      events.length !== 1 ||
      !event.confirmed ||
      candidates.filter((x) => x.events.includes(event)).length !== 1
    ) {
      skipped.push(
        org.name +
          " · " +
          (!events.length ? "sin evento" : "coincidencia ambigua o pendiente"),
      );
      return [];
    }
    const time = clock.format(event.start);
    if (card.detail?.time === time) {
      skipped.push(org.name + " · ya tiene las " + time);
      return [];
    }
    return [{ card, list, time, eventId: event.id, name: org.name }];
  });
  return { changes, skipped };
}

export function timedCard(card: Card, time: string): Card {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw Error("Hora inválida");
  return {
    ...card,
    detail: {
      checks: [],
      links: [],
      members: [],
      labels: [],
      cover: -1,
      ...card.detail,
      time,
    },
  };
}
