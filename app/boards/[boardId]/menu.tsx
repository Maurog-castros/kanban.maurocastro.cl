import { useState } from "react";
import Link from "next/link";
import { unstable_rethrow } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  Check,
  Ellipsis,
  History,
  Image as Photo,
  Info,
  Link2,
  Globe, Lock, User,
  Printer,
  Star,
  Users,
  X,
  Download,
  Settings,
} from "lucide-react";
import { background, colors, photos } from "@/lib/backgrounds";
import type { Lane } from "@/lib/board";
import { setArchived } from "../archive";
import { changeAccess } from "./access";
import type { BoardMember } from "@/lib/board";
import { star } from "../actions";
import { saveBackground } from "./background";
export type Preferences = {
  boardId: number;
  palette: string;
  starred: boolean;
  owner: boolean;
  admin: boolean;
  description: string;
  visibility: string;
};
export function BoardMenu({
  historyOpen,
  onHistory,
  slug,
  name,
  lists,
  people,
  preferences: p,
  palette,
  onChange,
}: {
  onHistory: () => void;
  historyOpen: boolean;
  slug: string;
  name: string;
  lists: Lane[];
  people: BoardMember[];
  preferences: Preferences;
  palette: string;
  onChange: (key: string) => void;
}) {
  const [view, setView] = useState("Menú"),
    [filter, search] = useState(""),
    [fav, setFav] = useState(p.starred),
    [pending, busy] = useState(false),
    [message, notify] = useState("");
  const members = "/members?board=" + encodeURIComponent(slug);
  function go(next: string) {
    setView(next);
    notify("");
    search("");
  }
  async function run(action: () => Promise<void>) {
    if (pending) return;
    notify("");
    busy(true);
    try {
      await action();
    } catch (error) {
      unstable_rethrow(error);
      notify("No se pudo completar la acción.");
    } finally {
      busy(false);
    }
  }
  const label = fav ? "Quitar de favoritos" : "Añadir a favoritos";
  const toggle = () =>
    run(async () => {
      await star(slug, !fav);
      setFav(!fav);
    });
  const icon = (
    <Star
      size={17}
      color={fav ? "#ffab00" : "currentColor"}
      fill={fav ? "#ffab00" : "none"}
    />
  );
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ name, lists }, null, 2)], {
        type: "application/json",
      }),
    );
    a.download = slug + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const published = p.visibility === "Pública";
  const Visibility = published ? Globe : p.visibility === "Privada" ? Lock : Users;
  const peopleOnly = people.filter(m => !m.agentId);
  function copyLink() {
    run(async () => {
      await navigator.clipboard.writeText(location.origin + location.pathname);
      notify(published ? "Enlace público copiado." : "Enlace copiado. Solo para miembros.");
    });
  }
  const gallery = view === "Fotos";
  const options = (gallery ? photos : colors).filter(([title]) =>
    title.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  return (
    <>
      <button disabled={pending} aria-label={label} onClick={toggle}>
        {icon}
      </button>
      <Visibility size={16} aria-label={p.visibility} />
      {p.owner && (
        <Link className="share" href={members}>
          <Users size={16} />
          Compartir
        </Link>
      )}
      <div className="boardActions">
        <button
          popoverTarget="board-menu"
          aria-label="Menú del tablero"
          onClick={() => go("Menú")}
        >
          <Ellipsis size={20} />
        </button>
        <button
          className="historyToggle"
          aria-controls="board-history"
          aria-expanded={historyOpen}
          title={historyOpen ? "Ocultar historial" : "Mostrar historial"}
          onClick={onHistory}
        >
          <History size={17} /> Historial
        </button>
      </div>
      <div className="boardMenu" popover="auto" id="board-menu">
        <div className="menuHeading">
          {view !== "Menú" && (
            <button aria-label="Volver" onClick={() => go("Menú")}>
              <ArrowLeft />
            </button>
          )}
          <strong>{view}</strong>
          <button
            aria-label="Cerrar menú"
            popoverTarget="board-menu"
            popoverTargetAction="hide"
          >
            <X />
          </button>
        </div>
        {view === "Menú" ? (
          <>
            <button popoverTarget="board-menu" popoverTargetAction="hide" onClick={onHistory}>
              <Info/>Historial por columna
            </button>
            {p.owner&&<Link href="/agents"><Users/>Agentes y claves API</Link>}
            {p.owner && (
              <Link href={members}>
                <Users />
                Compartir
              </Link>
            )}
            <button onClick={() => go("Acerca de este tablero")}>
              <Info />
              Acerca de este tablero
            </button>
            <button disabled={!p.admin} onClick={() => go("Cambiar visibilidad")}>
              <Visibility /> Visibilidad: {p.visibility}
            </button>
            <button onClick={() => go("Imprimir, exportar y compartir")}>
              <Download />
              Imprimir, exportar y compartir
            </button>
            <button disabled={pending} onClick={toggle}>
              {icon}
              {label}
            </button>
            {p.owner && (
              <>
                <hr />
                <Link href="/settings">
                  <Settings />
                  Configuración del espacio
                </Link>
              </>
            )}
            {p.admin && (
              <>
                <button onClick={() => go("Cambiar fondo")}>
                  <i style={{ background: background(palette, 400) }} />
                  Cambiar fondo
                </button>
              </>
            )}
            <hr />
            {p.admin && <button disabled={pending} onClick={() => {
              if (confirm("¿Archivar este tablero para todos los miembros? Se ocultará del inicio y se suspenderá el acceso hasta restaurarlo desde Archivados.")) {
                run(() => setArchived(p.boardId, true));
              }
            }}>
              <Archive /> Archivar tablero
            </button>}
            <Link href="/boards">
              <ArrowLeft />
              Cambiar de tablero
            </Link>
          </>
        ) : view === "Cambiar visibilidad" ? (
          <>
            {([
              ["private", "Privada", Lock, "Solo los miembros pueden ver este tablero."],
              ["public", "Pública", Globe, "Cualquiera con el enlace puede leer las listas, tarjetas, descripciones, fechas, etiquetas y listas de tareas. Solo los miembros con permiso pueden editar."]
            ] as const).map(([value, title, Icon, help]) =>
              <button key={value} className="accessChoice" disabled={pending || p.visibility === title}
                aria-pressed={p.visibility === title}
                onClick={() => run(async () => {
                  if (value === "public" && !confirm("¿Publicar las listas, tarjetas, descripciones, fechas, etiquetas y listas de tareas en Internet?")) return;
                  await changeAccess(slug, value);
                  notify("Visibilidad actualizada.");
                })}>
                <Icon color={value === "public" ? "#26c997" : "#ff745c"}/>
                <span>{title}<small>{help}</small></span>
                {p.visibility === title && <Check/>}
              </button>)}
            {published && <button onClick={copyLink}><Link2/>Copiar enlace público</button>}
          </>
        ) : view === "Acerca de este tablero" ? (
          <div>
            <h2><User/> Administradores del tablero</h2>
            {peopleOnly.filter(m => ["owner","admin"].includes(m.role)).map(m =>
              <div className="adminRow" key={m.id}>
                <i style={m.avatar ? {backgroundImage: "url("+JSON.stringify(m.avatar)+")"} : {}}>{!m.avatar && m.name[0]}</i>
                <span>{m.name}<small>{m.role === "owner" ? "Propietario" : "Administrador"}</small></span>
                {p.owner && m.role === "admin" && <select aria-label={"Rol de "+m.name} value="admin" disabled={pending}
                  onChange={e => {
                    const role = e.target.value === "editor" ? "editor" : "viewer";
                    run(() => changeAccess(slug, role, m.id));
                  }}>
                  <option value="admin">Admin</option><option value="editor">Editor</option><option value="viewer">Lector</option>
                </select>}
              </div>)}
            {p.owner && <>
              <select aria-label="Asignar administrador" disabled={pending} value="" onChange={e => {
                const id = Number(e.target.value);
                run(() => changeAccess(slug, "admin", id));
              }}>
                <option value="" disabled>Asignar administrador</option>
                {peopleOnly.filter(m => ["editor","viewer"].includes(m.role)).map(m =>
                  <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <p><Link href={members}>Invitar miembros</Link></p>
              <small>Los administradores pueden editar el tablero, cambiar el fondo y hacerlo público.</small>
            </>}
            <hr/>
            <strong>Descripción · {name}</strong>
            <p>{p.description}</p>
            {lists.length} listas ·{" "}
            {lists.reduce((n, l) => n + l.cards.length, 0)} tarjetas
          </div>
        ) : view === "Imprimir, exportar y compartir" ? (
          <>
            <button onClick={() => window.print()}>
              <Printer />
              Imprimir tablero
            </button>
            <button onClick={download}>
              <Download />
              Exportar listas y tarjetas en JSON
            </button>
            <button onClick={copyLink}>
              <Link2 />
              Copiar enlace
            </button>
          </>
        ) : (
          <>
            <button onClick={() => go(gallery ? "Cambiar fondo" : "Fotos")}>
              <Photo />
              {gallery ? "Colores" : "Fotos"}
            </button>
            {gallery && (
              <input
                type="search"
                aria-label="Buscar fotos"
                placeholder="Buscar fotos"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
            )}
            <div className="swatches">
              {options.map(([title, key]) => (
                <button
                  key={key}
                  disabled={pending || palette === key}
                  aria-pressed={palette === key}
                  style={{ background: background(key, 400) }}
                  onClick={() =>
                    run(async () => {
                      await saveBackground(slug, key);
                      onChange(key);
                    })
                  }
                >
                  <span>
                    {title}
                    {palette === key && <Check size={14} />}
                  </span>
                </button>
              ))}
            </div>
            {!options.length && <p>Sin resultados</p>}
            {gallery && (
              <small>
                Fotos de{" "}
                <a
                  href="https://unsplash.com/license"
                  target="_blank"
                  rel="noreferrer"
                >
                  Unsplash
                </a>
              </small>
            )}
          </>
        )}
        <div role="status">{pending ? "Guardando…" : message}</div>
      </div>
    </>
  );
}
