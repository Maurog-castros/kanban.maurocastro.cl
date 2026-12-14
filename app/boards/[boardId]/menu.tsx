import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Ellipsis,
  Image as Photo,
  Info,
  Link2,
  Lock,
  Printer,
  Star,
  Users,
  X,
  Download,
  Settings,
} from "lucide-react";
import { background, colors, photos } from "@/lib/backgrounds";
import type { Lane } from "@/lib/board";
import { star } from "../actions";
import { saveBackground } from "./background";
export type Preferences = {
  palette: string;
  starred: boolean;
  owner: boolean;
  description: string;
  visibility: string;
};
export function BoardMenu({
  slug,
  name,
  lists,
  preferences: p,
  palette,
  onChange,
}: {
  slug: string;
  name: string;
  lists: Lane[];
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
    } catch {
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
  const gallery = view === "Fotos";
  const options = (gallery ? photos : colors).filter(([title]) =>
    title.toLowerCase().includes(filter.trim().toLowerCase()),
  );
  return (
    <>
      <button disabled={pending} aria-label={label} onClick={toggle}>
        {icon}
      </button>
      <Lock size={16} aria-label={p.visibility} />
      {p.owner && (
        <Link className="share" href={members}>
          <Users size={16} />
          Compartir
        </Link>
      )}
      <button
        popoverTarget="board-menu"
        aria-label="Menú del tablero"
        onClick={() => go("Menú")}
      >
        <Ellipsis size={20} />
      </button>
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
            <Link href={"/boards/"+encodeURIComponent(slug)+"/history"}><Info/>Historial por columna</Link>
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
            <div className="visibility">
              <Lock />
              Visibilidad: {p.visibility}
            </div>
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
                <button onClick={() => go("Cambiar fondo")}>
                  <i style={{ background: background(palette, 400) }} />
                  Cambiar fondo
                </button>
              </>
            )}
            <hr />
            <Link href="/boards">
              <ArrowLeft />
              Cambiar de tablero
            </Link>
          </>
        ) : view === "Acerca de este tablero" ? (
          <div>
            <strong>{name}</strong>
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
            <button
              onClick={() =>
                run(async () => {
                  await navigator.clipboard.writeText(
                    location.origin + location.pathname,
                  );
                  notify("Enlace copiado. Solo para miembros.");
                })
              }
            >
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
