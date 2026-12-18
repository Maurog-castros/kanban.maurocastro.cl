import {AgentBadge} from "@/app/agents/identity";
import { photos } from "@/lib/backgrounds";
import { useRef } from "react";
import Markdown from "react-markdown";
import {
  Tag,
  Clock,
  SquareCheck,
  UserPlus,
  Paperclip,
  PanelTop,
  Image as Picture,
  SmilePlus,
  Link2,
  Plus,
  MessageSquareText,
} from "lucide-react";
import { commentAction, upload } from "../actions";
const menu = [
  ["Etiquetas", "Organizar, categorizar y priorizar", Tag],
  ["Fechas", "Fechas de inicio, vencimiento y recordatorios", Clock],
  ["Checklist", "Añadir subtareas", SquareCheck],
  ["Miembros", "Asignar miembros", UserPlus],
  ["Adjunto", "Añade archivos, enlaces y tarjetas", Paperclip],
  ["Campos personalizados", "Crear tus propios campos", PanelTop],
] as const;

export function coverStyle(d?: Detail) {
  if (!d) return;
  const layers = [];
  if (d.accessible && d.cover >= 0)
    layers.push(
      "repeating-linear-gradient(" +
        d.cover * 17 +
        "deg,transparent 0 6px,#ffffff40 6px 9px)",
    );
  if (d.image) layers.push('url("' + d.image + '") center/cover');
  return [...layers, colors[d.cover]].filter(Boolean).join(",") || undefined;
}
function avatar(name: string, url: string, agentId:number|null) {
  if(agentId)return <AgentBadge id={agentId}/>;
  return (
    <b
      className="face"
      style={url ? { backgroundImage: 'url("' + url + '")' } : {}}
    >
      {!url && name[0]}
    </b>
  );
}
import { useState, useEffect } from "react";
import type { Card, Lane, Detail, BoardMember } from "@/lib/board";
import { activity, change } from "../actions";
import "./detail.css";
import { colors } from "@/lib/labels";
const names = [
  "Verde",
  "Amarillo",
  "Rojo",
  "Violeta",
  "Azul",
  "Rosa",
  "Naranja",
  "Turquesa",
  "Lima",
  "Gris",
];
export function DetailView({
  initialMembers,
  card,
  lane,
  lists,
  slug,
  update,
  close,
  archive,
}: {
  initialMembers: BoardMember[];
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
    if (d.start && t.due && d.start > t.due)
      return fail("El inicio debe ser anterior al vencimiento.");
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
      const revision=rows.flatMap(l=>l.cards).find(x=>x.id===t.id)?.revision;
      set({...t, revision});
      if (comment) write("");
      baseline(JSON.stringify([{...t,revision}, list, d, position]));
      toggle(true);
      await activity(slug, card.id).then(load).catch(()=>fail("Guardado. Vuelve a abrir para actualizar el historial."));
      return true;
    } catch {
      fail("No se pudo guardar. Copia tus cambios y recarga para comprobar si hubo otra edición.");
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
  const [filter, search] = useState(""),
    [link, url] = useState(""),
    [caption, label] = useState(""),
    [original, restore] = useState(""),
    [editing, edit] = useState(0),
    [draft, type] = useState(""),
    [emoji, pick] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const [anchor, locate] = useState({ left: 0, top: 0 });

  useEffect(() => {
    const hash = location.hash.slice(1);
    if (hash && info)
      document.getElementById(hash)?.scrollIntoView({ block: "center" });
  }, [info]);
  function popup(name: string, el: HTMLElement) {
    const r = el.getBoundingClientRect();
    locate({
      left: Math.max(8, Math.min(r.left, innerWidth - 322)),
      top: Math.max(
        8,
        Math.min(
          r.bottom + 7,
          innerHeight - (name === "Adjunto" || name === "Portada" ? 635 : 490),
        ),
      ),
    });
    search("");
    url("");
    label("");
    show(panel === name ? "" : name);
  }
  const members = info?.members ?? initialMembers;
  const matches = members.filter(m =>
    (m.name + " #" + m.id).toLowerCase().includes(filter.trim().toLowerCase())
  );
  const groups = lists.flatMap((l) =>
    l.cards.flatMap(
      (c) =>
        (c.id === t.id ? d : c.detail)?.checks.map((g) => ({
          ...g,
          source: c.title,
        })) ?? [],
    ),
  );
  async function file(f: File, cover = false) {
    if (!f || busy) return;
    if (!f.size || f.size > 850000) {
      fail("Elige un archivo de hasta 850 KB.");
      return;
    }
    wait(true);
    fail("");
    try {
      const data = new FormData();
      data.set("file", f);
      const result = await upload(slug, t.id, data);
      if (cover && !result.image) throw Error();
      patch({
        links: [...d.links, result.url],
        captions: { ...d.captions, [result.url]: f.name },
        ...(cover ? { image: result.url, cover: -1 } : {}),
      });
      show("");
    } catch {
      fail("No se pudo cargar. Para portadas usa JPG, PNG o WebP.");
    } finally {
      wait(false);
    }
  }
  function attach(href: string, name: string) {
    if (!/^https?:\/\//i.test(href) || !URL.canParse(href))
      return fail("Enlace inválido");
    patch({
      links: Array.from(new Set([...d.links, href])),
      captions: { ...d.captions, [href]: name || href },
    });
    show("");
  }
  async function respond(
    id: number,
    action: "edit" | "delete" | "react",
    value = "",
  ) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      load(await commentAction(slug, t.id, id, action, value));
      pick(0);
      edit(0);
    } catch {
      fail("No se pudo actualizar el comentario.");
    } finally {
      wait(false);
    }
  }
  function format(prefix: string, suffix = "") {
    const a = area.current!;
    const value = a.value.slice(a.selectionStart, a.selectionEnd) || "texto";
    const start = a.selectionStart;
    a.setRangeText(prefix + value + suffix);
    set({ ...t, description: a.value });
    a.focus();
    a.setSelectionRange(
      start + prefix.length,
      start + prefix.length + value.length,
    );
  }
  const isCover = panel === "Portada";
  const chooser = (
    <label className="choose">
      {isCover ? "Cargar una imagen de portada" : "Elige un archivo"}
      <input
        type="file"
        accept={isCover ? "image/jpeg,image/png,image/webp" : undefined}
        onChange={(e) => {
          if (e.target.files?.[0]) file(e.target.files[0], isCover);
        }}
      />
    </label>
  );
  const palette = (
    <div className="palette">
      {colors.map((color, i) => (
        <button
          key={color}
          title={names[i]}
          aria-pressed={isCover ? d.cover === i : d.labels.includes(i)}
          style={{ background: coverStyle({ ...d, image: "", cover: i }) }}
          onClick={() =>
            patch(
              isCover
                ? { image: "", cover: d.cover === i ? -1 : i }
                : { labels: flip(d.labels, i) },
            )
          }
        >
          {(isCover ? d.cover === i : d.labels.includes(i))
            ? "✓"
            : d.accessible
              ? names[i][0]
              : ""}
        </button>
      ))}
    </div>
  );

  return (
    <div
      className="sheet"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        if (f) file(f, isCover);
      }}
    >
      <div
        className="strip"
        style={{
          background: coverStyle(d),
          minHeight: d.image ? 105 : undefined,
        }}
      >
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
        <button
          title="Portada"
          onClick={(e) => popup("Portada", e.currentTarget)}
        >
          <Picture size={17} />
        </button>
        <button
          aria-label="Acciones"
          onClick={(e) => popup("Acciones", e.currentTarget)}
        >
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
          {([["Añadir", "", Plus], ...menu.slice(2, 5)] as const).map(
            ([name, , Icon]) => (
              <button
                key={String(name)}
                aria-pressed={panel === name}
                onClick={(e) => popup(String(name), e.currentTarget)}
              >
                <Icon size={16} />
                {String(name)}
              </button>
            ),
          )}
        </div>
        {panel && panel !== "Editar" && (
          <div
            className="veil"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) show("");
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                show("");
              }
            }}
          >
            <div
              className="pop"
              style={{
                ...anchor,
                maxHeight:
                  "min(620px, calc(100dvh - " + (anchor.top + 15) + "px))",
              }}
              key={panel}
            >
              <strong>
                {panel === "Añadir"
                  ? "Añadir a la tarjeta"
                  : panel === "Checklist"
                    ? "Añadir lista de comprobación"
                    : panel === "Adjunto"
                      ? "Adjuntar"
                      : panel}
                <button
                  autoFocus={panel !== "Checklist" && panel !== "Miembros"}
                  aria-label="Cerrar opciones"
                  onClick={() => show("")}
                >
                  ×
                </button>
              </strong>
              {panel === "Añadir" &&
                menu.map(([name, hint, Icon]) => (
                  <button
                    className="option"
                    key={name}
                    onClick={() => show(name)}
                  >
                    <Icon size={19} />
                    <span>
                      {name}
                      <small>{hint}</small>
                    </span>
                  </button>
                ))}
              {panel === "Checklist" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget),
                      name = String(data.get("name")).trim(),
                      source = Number(data.get("source"));
                    if (!name) return;
                    const items =
                      source === -2
                        ? t.description
                            .split("\n")
                            .map((x) => x.replace(/^[-*# ]+/, "").trim())
                            .filter(Boolean)
                            .map((text) => ({ text, done: false }))
                        : (groups[source]?.items.map((i) => ({
                            ...i,
                            done: false,
                          })) ?? []);
                    check((a) => a.push({ name, items }));
                    show("");
                  }}
                >
                  Título
                  <input
                    name="name"
                    autoFocus
                    onFocus={(e) => e.target.select()}
                    required
                    defaultValue="Checklist"
                  />
                  Copiar elementos desde…
                  <select name="source">
                    <option value="-1">(ninguna)</option>
                    {t.description.trim() && (
                      <option value="-2">
                        Generar desde la descripción por líneas
                      </option>
                    )}
                    {groups.map((g, i) => (
                      <option key={i} value={i}>
                        {g.source} · {g.name}
                      </option>
                    ))}
                  </select>
                  <button className="save">Añadir</button>
                </form>
              )}
              {panel === "Miembros" && (
                <>
                  <input
                    autoFocus
                    placeholder="Buscar por nombre o ID"
                    aria-label="Buscar miembros"
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                  />
                  {["Agentes", "Personas"].map(group => {
                    const rows = matches.filter(m => Boolean(m.agentId) === (group === "Agentes"));
                    if (!rows.length) return null;
                    return (
                      <div role="group" aria-label={group} key={group} className="memberGroup">
                        <small>{group} · {rows.length}</small>
                        {rows.map(m => {
                          const selected = d.members.includes(m.id);
                          return (
                            <button type="button" className="option" key={m.id}
                              aria-pressed={selected} disabled={busy}
                              onClick={() => patch({ members: flip(d.members, m.id) })}>
                              {avatar(m.name, m.avatar, m.agentId)}
                              <span>{m.agentId ? m.name.replace(/^Agente · /, "") : m.name}</span>
                              <span aria-hidden="true">{selected ? "✓" : "+"}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                  {!matches.length && <small>Sin coincidencias en este tablero.</small>}
                  {!filter.trim() && !members.some(m => m.agentId) &&
                    <small>No hay agentes con acceso a este tablero.</small>}
                  <button className="save" disabled={busy || !dirty || !t.title.trim()}
                    onClick={async () => { if (await save()) show(""); }}>
                    {busy ? "Guardando…" : "Guardar cambios"}
                  </button>
                  {error && <small role="alert">{error}</small>}
                </>
              )}
              {panel === "Adjunto" && (
                <>
                  Adjunta un archivo de tu ordenador
                  <small>Arrastra y suelta aquí · hasta 850 KB</small>
                  {chooser}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      attach(link, caption);
                    }}
                  >
                    Busca o pega un enlace *
                    <input
                      required
                      placeholder="Buscar o pegar una URL"
                      value={link}
                      onChange={(e) => url(e.target.value)}
                    />
                    Texto que se muestra (opcional)
                    <input
                      placeholder="Texto que se debe mostrar"
                      value={caption}
                      onChange={(e) => label(e.target.value)}
                    />
                    <small>Visto recientemente</small>
                    {info?.recent
                      .filter((x) =>
                        x.title.toLowerCase().includes(link.toLowerCase()),
                      )
                      .slice(0, 5)
                      .map((x) => (
                        <button
                          type="button"
                          className="option"
                          key={x.href}
                          onClick={() => {
                            url(location.origin + x.href);
                            label(x.title);
                          }}
                        >
                          <PanelTop size={16} />
                          <span>
                            {x.title}
                            <small>
                              {x.board} ·{" "}
                              {new Date(x.stamp).toLocaleString("es-CL")}
                            </small>
                          </span>
                        </button>
                      ))}
                    <div>
                      <button type="button" onClick={() => show("")}>
                        Cancelar
                      </button>{" "}
                      <button className="save" disabled={!URL.canParse(link)}>
                        Insertar
                      </button>
                    </div>
                  </form>
                </>
              )}
              {panel === "Etiquetas" && palette}
              {isCover && (
                <>
                  Tamaño
                  <div className="sizes">
                    {[false, true].map((full) => (
                      <button
                        key={String(full)}
                        aria-pressed={!!d.full === full}
                        onClick={() => patch({ full })}
                        style={{ background: coverStyle(d) || "#195caa" }}
                      >
                        <span
                          style={{ background: full ? "#0004" : "#242528" }}
                        >
                          {full ? "Completa" : "Franja"}
                        </span>
                      </button>
                    ))}
                  </div>
                  <button onClick={() => patch({ cover: -1, image: "" })}>
                    Quitar portada
                  </button>
                  Colores{palette}
                  <button
                    aria-pressed={!!d.accessible}
                    onClick={() => patch({ accessible: !d.accessible })}
                  >
                    {d.accessible ? "Desactivar" : "Activar"} modo apto para
                    daltónicos
                  </button>
                  {chooser}
                  <small>Arrastra una imagen aquí · máximo 850 KB</small>
                  Fotos de Unsplash
                  <input
                    placeholder="Buscar fotos"
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                  />
                  <div className="gallery">
                    {photos
                      .filter(([name]) =>
                        name.toLowerCase().includes(filter.toLowerCase()),
                      )
                      .map(([name, id]) => {
                        const image =
                          "https://images.unsplash.com/photo-" +
                          id +
                          "?w=900&fit=crop";
                        return (
                          <button
                            key={id}
                            title={name}
                            style={{
                              background: "url(" + image + ") center/cover",
                            }}
                            onClick={() => patch({ image, cover: -1 })}
                          />
                        );
                      })}
                  </div>
                </>
              )}
              {panel === "Fechas" && (
                <>
                  Inicio
                  <input
                    type="date"
                    value={d.start || ""}
                    onChange={(e) => patch({ start: e.target.value })}
                  />
                  Vencimiento
                  <input
                    type="date"
                    min={d.start}
                    value={t.due}
                    onChange={(e) => set({ ...t, due: e.target.value })}
                  />
                  <input
                    type="time"
                    value={d.time}
                    onChange={(e) => patch({ time: e.target.value })}
                  />
                  Recordatorio en el tablero
                  <select
                    value={d.reminder ?? -1}
                    onChange={(e) =>
                      patch({ reminder: Number(e.target.value) })
                    }
                  >
                    {[-1, 0, 10, 60, 1440].map((x, i) => (
                      <option key={x} value={x}>
                        {
                          [
                            "Ninguno",
                            "Al vencer",
                            "10 minutos antes",
                            "1 hora antes",
                            "1 día antes",
                          ][i]
                        }
                      </option>
                    ))}
                  </select>
                  <button className="save" onClick={() => show("")}>
                    Listo
                  </button>
                </>
              )}
              {panel === "Campos personalizados" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    patch({
                      fields: [
                        ...(d.fields ?? []),
                        {
                          name: String(data.get("key")),
                          value: String(data.get("value")),
                        },
                      ],
                    });
                    show("");
                  }}
                >
                  <input required placeholder="Nombre del campo" name="key" />
                  <input name="value" placeholder="Valor" />
                  <button className="save">Añadir campo</button>
                </form>
              )}
              {panel === "Acciones" && (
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
              )}
            </div>
          </div>
        )}
        {d.fields?.map((f, i) => (
          <div className="customField" key={i}>
            <span>{f.name}</span>
            <input
              aria-label={f.name}
              value={f.value}
              onChange={(e) =>
                patch({
                  fields: d.fields?.map((v, j) =>
                    i === j ? { ...v, value: e.target.value } : v,
                  ),
                })
              }
            />
            <button
              aria-label={`Eliminar campo ${f.name}`}
              onClick={() =>
                patch({ fields: d.fields?.filter((_, j) => i !== j) })
              }
            >
              ×
            </button>
          </div>
        ))}
        <div className="meta">
          <div>
            Etiquetas
            <div>
              {d.labels.map((i) => (
                <button
                  key={i}
                  style={{
                    background: coverStyle({ ...d, image: "", cover: i }),
                    width: 48,
                  }}
                  title={names[i]}
                  onClick={(e) => popup("Etiquetas", e.currentTarget)}
                >
                  　
                </button>
              ))}
              <button onClick={(e) => popup("Etiquetas", e.currentTarget)}>
                ＋
              </button>
            </div>
          </div>
          <div>
            {d.start ? "Inicio · " + d.start + " / " : ""}Vencimiento
            <div>
              <button onClick={(e) => popup("Fechas", e.currentTarget)}>
                {t.due
                  ? new Date(t.due + "T12:00").toLocaleDateString("es-CL", {
                      day: "numeric",
                      month: "short",
                    }) +
                    " " +
                    d.time
                  : "Añadir fecha"}{" "}
                {overdue && <em>Plazo vencido</em>}{" "}
                {t.completed && "Completada"} ▾
              </button>
            </div>
          </div>
          <div className="assignedMembers">
            {members
              .filter((m) => d.members.includes(m.id))
              .map((m) => (
                <button
                  key={m.id}
                  title={m.name}
                  onClick={(e) => popup("Miembros", e.currentTarget)}
                >
                  {avatar(m.name, m.avatar, m.agentId)}
                  <span>{m.name}</span>
                </button>
              ))}
          </div>
        </div>
        <h3>
          ☰　Descripción
          <button
            onClick={() => {
              restore(t.description);
              show("Editar");
            }}
          >
            Editar
          </button>
        </h3>
        {panel === "Editar" ? (
          <div className="editor">
            {[
              ["Tt", "## "],
              ["B", "**", "**"],
              ["I", "*", "*"],
              ["• Lista", "- "],
              ["1.", "1. "],
              ["Enlace", "[", "](https://)"],
              ["Imagen", "![", "](https://)"],
              ["Código", "`", "`"],
            ].map(([name, start, end]) => (
              <button key={name} onClick={() => format(start, end)}>
                {name}
              </button>
            ))}
            <textarea
              ref={area}
              autoFocus
              aria-label="Descripción"
              maxLength={10000}
              value={t.description}
              onChange={(e) => set({ ...t, description: e.target.value })}
            />
            <button
              className="save"
              disabled={busy}
              onClick={() =>
                save().then((ok) => {
                  if (ok) show("");
                })
              }
            >
              Guardar
            </button>{" "}
            <button
              onClick={() => {
                set({ ...t, description: original });
                show("");
              }}
            >
              Cancelar
            </button>
            <details>
              <summary>Guía de formato</summary>Markdown · **negrita**,
              *cursiva*, ## título, - lista, [texto](https://…),
              ![imagen](https://…)
            </details>
          </div>
        ) : (
          <div
            className="markdown"
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest("a")) {
                restore(t.description);
                show("Editar");
              }
            }}
          >
            <Markdown skipHtml>
              {t.description || "Añade una descripción…"}
            </Markdown>
          </div>
        )}
        {d.links.map((url, i) => (
          <p key={i}>
            <a href={url} target="_blank" rel="noreferrer">
              {d.captions?.[url] || url}
            </a>{" "}
            <button
              onClick={() =>
                patch({
                  links: d.links.filter((_, j) => i !== j),
                  image: d.image === url ? "" : d.image,
                  captions: Object.fromEntries(
                    Object.entries(d.captions || {}).filter(([k]) => k !== url),
                  ),
                })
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
          <MessageSquareText size={16} />
          Comentarios y actividad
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
            <div key={e.id} className="event" id={"event-" + e.id}>
              {avatar(e.name, e.avatar, e.agentId)}
              <div>
                {e.agentId?<a href={"/boards/"+encodeURIComponent(slug)+"/history?author="+e.agentId} title="Ver actividad de este agente"><strong>{e.name}</strong></a>:<strong>{e.name}</strong>} {!e.comment && <span style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{e.text}</span>}{" "}
                <a href={"?card=" + t.id + "#event-" + e.id}>
                  {new Date(e.stamp * 1000).toLocaleString("es-CL", {
                    timeZone: "America/Santiago",
                    hourCycle: "h23",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </a>{" "}
                <button
                  title="Copiar enlace"
                  onClick={() =>
                    navigator.clipboard.writeText(
                      location.origin +
                        location.pathname +
                        "?card=" +
                        t.id +
                        "#event-" +
                        e.id,
                    )
                  }
                >
                  <Link2 size={13} />
                </button>
                {e.comment && (
                  <>
                    {editing === e.id ? (
                      <>
                        <textarea
                          value={draft}
                          maxLength={4000}
                          onChange={(v) => type(v.target.value)}
                        />
                        <button
                          disabled={!draft.trim()}
                          onClick={() => respond(e.id, "edit", draft)}
                        >
                          Guardar edición
                        </button>
                        <button onClick={() => edit(0)}>Cancelar</button>
                      </>
                    ) : (
                      <div className="bubble">{e.text}</div>
                    )}
                    {e.reactions.map((r) => (
                      <button
                        key={r.emoji}
                        aria-pressed={r.mine}
                        onClick={() => respond(e.id, "react", r.emoji)}
                      >
                        {r.emoji} {r.count}
                      </button>
                    ))}
                    <button
                      title="Reaccionar"
                      onClick={() => pick(emoji === e.id ? 0 : e.id)}
                    >
                      <SmilePlus size={16} />
                    </button>
                    {e.mine && (
                      <>
                        <button
                          onClick={() => {
                            edit(e.id);
                            type(e.text);
                          }}
                        >
                          Editar
                        </button>
                        <button
                          onClick={() => {
                            if (confirm("¿Eliminar comentario?"))
                              respond(e.id, "delete");
                          }}
                        >
                          Eliminar
                        </button>
                      </>
                    )}
                    {emoji === e.id && (
                      <div>
                        {["👍", "❤️", "🤣", "🎉", "😮", "😢", "🚀"].map((v) => (
                          <button
                            key={v}
                            onClick={() => respond(e.id, "react", v)}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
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
