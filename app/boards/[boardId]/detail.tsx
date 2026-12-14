import { useState, useEffect } from "react";
import type { Card, Lane, Detail } from "@/lib/board";
import { activity, change } from "../actions";
import "./detail.css";
const colors = [
  "#226e52",
  "#9e6813",
  "#ae412e",
  "#694fa0",
  "#195caa",
  "#a64475",
];
const names = ["Verde", "Amarillo", "Rojo", "Violeta", "Azul", "Rosa"];
export function DetailView({
  card,
  lane,
  lists,
  slug,
  update,
  close,
  archive,
}: {
  card: Card;
  lane: Lane;
  lists: Lane[];
  slug: string;
  update: (l: Lane[]) => void;
  close: () => void;
  archive: () => void;
}) {
  const [t, set] = useState(card),
    [list, move] = useState(lane.id),
    [panel, show] = useState(""),
    [note, write] = useState(""),
    [all, toggle] = useState(true),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const [info, load] = useState<Awaited<ReturnType<typeof activity>>>();
  const [d, details] = useState<Detail>(
    card.detail ?? {
      labels: [],
      members: [],
      checks: [],
      links: [],
      cover: -1,
      time: "",
    },
  );
  useEffect(() => {
    activity(slug, card.id)
      .then(load)
      .catch(() => fail("No se pudo cargar la actividad"));
  }, [slug, card.id]);
  const [position, place] = useState<number>();
  const [saved, baseline] = useState(JSON.stringify([t, list, d, position]));
  const dirty = saved !== JSON.stringify([t, list, d, position]);
  function patch(p: Partial<Detail>) {
    details({ ...d, ...p });
  }
  function check(fn: (checks: Detail["checks"]) => void) {
    const checks = structuredClone(d.checks);
    fn(checks);
    patch({ checks });
  }
  async function save(comment = "") {
    if (!t.title.trim() || busy) return;
    wait(true);
    fail("");
    try {
      const rows = await change(slug, {
        type: "save",
        list,
        position,
        card: { ...t, detail: d },
        detailSave: true,
        comment,
      });
      update(rows);
      if (comment) write("");
      baseline(JSON.stringify([t, list, d, position]));
      toggle(true);
      load(await activity(slug, card.id));
    } catch {
      fail("No se pudo guardar. Reintenta.");
    } finally {
      wait(false);
    }
  }
  const [now] = useState(() => Date.now());
  const overdue =
    t.due &&
    !t.completed &&
    Date.parse(t.due + "T" + (d.time || "23:59")) < now;
  const flip = (a: number[], i: number) =>
    a.includes(i) ? a.filter((x) => x !== i) : [...a, i];
  const buttons = ["＋ Añadir", "☑ Checklist", "♙ Miembros", "⌕ Adjunto"];
  return (
    <div className="sheet">
      <div className="strip" style={{ background: colors[d.cover] }}>
        <select
          aria-label="Lista"
          value={list}
          onChange={(e) => {
            move(e.target.value);
            place(undefined);
          }}
        >
          {lists.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
        </select>
        <button title="Portada" onClick={() => show("Portada")}>
          ▧
        </button>
        <button aria-label="Acciones" onClick={() => show("Acciones")}>
          •••
        </button>
        <button aria-label="Cerrar" onClick={close}>
          ✕
        </button>
      </div>
      <div className="bodyCard">
        <div className="headline">
          <input
            type="checkbox"
            aria-label="Completar tarjeta"
            checked={t.completed}
            onChange={(e) => set({ ...t, completed: e.target.checked })}
          />
          <input
            aria-label="Título"
            maxLength={255}
            value={t.title}
            onChange={(e) => set({ ...t, title: e.target.value })}
          />
        </div>
        <div className="tools">
          {buttons.map((b, i) => (
            <button
              key={b}
              onClick={() => {
                if (i === 1) {
                  check((a) => a.push({ name: "Checklist", items: [] }));
                  show("");
                } else show(panel === b ? "" : b);
              }}
            >
              {b}
            </button>
          ))}
        </div>
        {panel && panel !== "Editar" && (
          <div className="options">
            <button aria-label="Cerrar opciones" onClick={() => show("")}>
              ×
            </button>
            {panel === "Acciones" ? (
              <>
                <select
                  aria-label="Posición"
                  value={position ?? ""}
                  onChange={(e) => place(Number(e.target.value))}
                >
                  <option value="" disabled>
                    Posición
                  </option>
                  {Array.from(
                    {
                      length:
                        1 +
                        (lists
                          .find((l) => l.id === list)
                          ?.cards.filter((c) => c.id !== t.id).length ?? 0),
                    },
                    (_, i) => (
                      <option key={i} value={i}>
                        {i + 1}
                      </option>
                    ),
                  )}
                </select>
                <button onClick={archive}>Archivar tarjeta</button>
              </>
            ) : panel === buttons[2] ? (
              info?.members.map((m) => (
                <button
                  key={m.id}
                  aria-pressed={d.members.includes(m.id)}
                  onClick={() => patch({ members: flip(d.members, m.id) })}
                >
                  {m.name}
                </button>
              ))
            ) : panel === buttons[3] ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const link = String(
                    new FormData(e.currentTarget).get("link"),
                  );
                  patch({ links: [...d.links, link] });
                  show("");
                }}
              >
                <input
                  type="url"
                  pattern="https?://.+"
                  required
                  name="link"
                  placeholder="https://…"
                />
                <button>Adjuntar enlace</button>
              </form>
            ) : (
              <>
                {panel === "Portada" ? "Portada" : "Etiquetas"}{" "}
                {colors.map((color, i) => (
                  <button
                    key={i}
                    title={names[i]}
                    style={{ background: color }}
                    onClick={() =>
                      panel === "Portada"
                        ? patch({ cover: d.cover === i ? -1 : i })
                        : patch({ labels: flip(d.labels, i) })
                    }
                  >
                    {(
                      panel === "Portada" ? d.cover === i : d.labels.includes(i)
                    )
                      ? "✓"
                      : "　"}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
        <div className="meta">
          <div>
            Etiquetas
            <div>
              {d.labels.map((i) => (
                <button
                  key={i}
                  style={{ background: colors[i], width: 48 }}
                  title={names[i]}
                  onClick={() => show(buttons[0])}
                >
                  　
                </button>
              ))}
              <button onClick={() => show(buttons[0])}>＋</button>
            </div>
          </div>
          <div>
            Vencimiento
            <div>
              <input
                aria-label="Fecha"
                type="date"
                value={t.due}
                onChange={(e) => set({ ...t, due: e.target.value })}
              />
              {t.due && (
                <input
                  aria-label="Hora"
                  type="time"
                  value={d.time}
                  onChange={(e) => patch({ time: e.target.value })}
                />
              )}{" "}
              {overdue && <em>Plazo vencido</em>}
              {t.completed && "Completada"}
            </div>
          </div>
          {info?.members
            .filter((m) => d.members.includes(m.id))
            .map((m) => (
              <strong key={m.id}>{m.name}</strong>
            ))}
        </div>
        <h3>
          ☰　Descripción<button onClick={() => show("Editar")}>Editar</button>
        </h3>
        {panel === "Editar" ? (
          <textarea
            autoFocus
            aria-label="Descripción"
            maxLength={10000}
            value={t.description}
            onChange={(e) => set({ ...t, description: e.target.value })}
          />
        ) : (
          <p onClick={() => show("Editar")}>
            {t.description || "Añade una descripción…"}
          </p>
        )}
        {d.links.map((url, i) => (
          <p key={i}>
            <a href={url} target="_blank" rel="noreferrer">
              {url}
            </a>{" "}
            <button
              onClick={() =>
                patch({ links: d.links.filter((_, j) => i !== j) })
              }
            >
              Quitar
            </button>
          </p>
        ))}
        {d.checks.map((group, i) => {
          const pct = Math.round(
            (100 * group.items.filter((x) => x.done).length) /
              (group.items.length || 1),
          );
          return (
            <div key={i}>
              <h3>
                ☑{" "}
                <input
                  aria-label="Nombre del checklist"
                  value={group.name}
                  onChange={(e) => check((a) => (a[i].name = e.target.value))}
                />
                <button onClick={() => check((a) => a.splice(i, 1))}>
                  Eliminar
                </button>
              </h3>
              {pct}% <progress value={pct} max={100} />
              {group.items.map((item, j) => (
                <div className="item" key={j}>
                  <input
                    type="checkbox"
                    aria-label={item.text}
                    checked={item.done}
                    onChange={() =>
                      check((a) => (a[i].items[j].done = !item.done))
                    }
                  />
                  <input
                    aria-label="Elemento"
                    value={item.text}
                    onChange={(e) =>
                      check((a) => (a[i].items[j].text = e.target.value))
                    }
                  />
                  <button onClick={() => check((a) => a[i].items.splice(j, 1))}>
                    ×
                  </button>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = String(
                    new FormData(e.currentTarget).get("item"),
                  ).trim();
                  if (text) {
                    check((a) => a[i].items.push({ text, done: false }));
                    e.currentTarget.reset();
                  }
                }}
              >
                <input name="item" required placeholder="Añade un elemento" />
                <button>Añadir</button>
              </form>
            </div>
          );
        })}
      </div>
      <aside>
        <h3>
          ☵　Comentarios y actividad
          <button onClick={() => toggle(!all)}>
            {all ? "Ocultar detalles" : "Mostrar detalles"}
          </button>
        </h3>
        <textarea
          placeholder="Escribe un comentario…"
          maxLength={4000}
          value={note}
          onChange={(e) => write(e.target.value)}
        />
        {note.trim() && (
          <button disabled={busy} onClick={() => save(note)}>
            Comentar
          </button>
        )}
        {dirty && (
          <p role="status">
            Guarda los cambios para registrarlos en la actividad.
          </p>
        )}
        {!info && !error && <p>Cargando actividad…</p>}
        {info && !info.events.some((e) => all || e.comment) && (
          <p>
            {all
              ? "Sin actividad registrada. Los cambios se mostrarán aquí al guardar."
              : "Sin comentarios."}
          </p>
        )}
        {info?.events
          .filter((e) => all || e.comment)
          .map((e) => (
            <div key={e.id} className="event">
              <b>{e.name[0]}</b>
              <div>
                <strong>{e.name}</strong> {e.text}
                <small>
                  {new Date(e.stamp * 1000).toLocaleString("es-CL", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
              </div>
            </div>
          ))}
      </aside>
      <div className="saveRow" role="status">
        {error || (busy ? "Guardando…" : dirty ? "Cambios pendientes" : "")}
        <button
          className="save"
          disabled={busy || !t.title.trim()}
          onClick={() => save(note)}
        >
          Guardar
        </button>
      </div>
    </div>
  );
}
