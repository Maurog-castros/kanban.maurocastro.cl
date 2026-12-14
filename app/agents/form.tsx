"use client";
import { AgentBadge } from "./identity";
import Link from "next/link";
import { useRef, useState } from "react";
import {
  ArrowLeft,
  Plus,
  KeyRound,
  Terminal,
  CodeXml,
  Sun,
  Blocks,
  ShieldCheck,
  Copy,
  RotateCw,
  SlidersHorizontal,
  Ban,
  X,
  BookOpen,
} from "lucide-react";
import s from "./keys.module.css";

const providers = [
  { name: "Codex", icon: Terminal, color: "#72d9bc" },
  { name: "Claude Code", icon: Sun, color: "#ffab80" },
  { name: "iamiko.cl", icon: Blocks, color: "#b59aff" },
  { name: "OpenCode", icon: CodeXml, color: "#82bcff" },
];
type Agent = {
  id: number;
  name: string;
  revoked: boolean;
  issued: string;
  last: string;
  roles: Record<number, string>;
};
type Mode = "create" | "access" | "rotate" | "revoke" | "secret";
export function AgentPanel({
  boards,
  agents,
  manage,
  policy,
}: {
  boards: { id: number; name: string; slug: string }[];
  agents: Agent[];
  policy: Record<string, string>;
  manage: (data: FormData) => Promise<{ key: string; error: string }>;
}) {
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<Mode>("create"),
    [current, select] = useState<Agent>(),
    [provider, pick] = useState("Codex"),
    [name, setName] = useState(""),
    [secret, reveal] = useState(""),
    [busy, wait] = useState(false),
    [message, notify] = useState(""),
    [status, announce] = useState("");
  const titles = {
    create: "Crear clave API",
    access: "Permisos por tablero",
    rotate: current?.revoked ? "Generar nueva clave" : "Rotar clave",
    revoke: "Revocar clave",
    secret: "Clave API generada",
  };
  function open(next: Mode, agent?: Agent, tool = "Codex") {
    form.current?.reset();
    select(agent);
    pick(tool);
    setName(agent?.name ?? tool);
    setMode(next);
    notify("");
    announce("");
    reveal("");
    dialog.current?.showModal();
  }
  async function save(data: FormData) {
    if (busy) return;
    data.set("action", mode);
    if (current) data.set("id", String(current.id));
    if (mode === "create") {
      const full = [provider, String(data.get("alias") || "").trim()]
        .filter(Boolean)
        .join(" · ");
      if (agents.some((a) => a.name.toLowerCase() === full.toLowerCase()))
        return notify(
          "Esta cuenta ya existe. Añade un nombre para distinguirla o gestiona su clave actual.",
        );
      data.set("name", full);
      setName(full);
    }
    wait(true);
    notify("");
    try {
      const result = await manage(data);
      if (result.error) return notify(result.error);
      if (result.key) {
        reveal(result.key);
        setMode("secret");
      } else {
        dialog.current?.close();
        announce(
          mode === "revoke" ? "Clave revocada." : "Permisos actualizados.",
        );
      }
    } catch {
      notify(
        "No se pudo confirmar el cambio. Actualiza la página antes de repetirlo.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <main className={s.shell}>
      <div className={s.wrap}>
        <header>
          <Link href="/boards">
            <ArrowLeft size={16} /> Tableros
          </Link>
          <a href="#guia">
            <BookOpen size={16} /> Guía de conexión
          </a>
        </header>
        <h1>Claves API de agentes</h1>
        <p>
          Elige un agente y define qué tableros puede consultar o editar en Mi
          Kanban.
        </p>
        <div className={s.grid}>
          {providers.map(({ name: tool, icon: Icon, color }) => {
            const count = agents.filter(
              (a) =>
                !a.revoked &&
                (a.name === tool || a.name.startsWith(tool + " · ")),
            ).length;
            return (
              <article key={tool}>
                <span style={{ color, background: color + "18" }}>
                  <Icon size={22} />
                </span>
                <h2>{tool}</h2>
                <p>
                  {count === 1 ? "1 clave activa" : count + " claves activas"}
                </p>
                <button
                  disabled={!boards.length}
                  aria-label={"Crear clave para " + tool}
                  onClick={() => open("create", undefined, tool)}
                >
                  <Plus size={16} />
                  Crear clave
                </button>
              </article>
            );
          })}
        </div>
        {!boards.length && (
          <p>Necesitas un tablero propio para crear claves.</p>
        )}
        <h2 className={s.heading}>
          Cuentas de agentes <small>{agents.length}</small>
        </h2>
        <div role="status">{status}</div>
        {!agents.length && (
          <section className={s.empty}>
            <KeyRound />
            <h2>Aún no hay claves</h2>
            <p>
              Al crear la primera podrás revisar aquí su estado, permisos y
              último uso.
            </p>
          </section>
        )}
        {agents.map((a) => (
          <section key={a.id} id={"agent-" + a.id} className={s.row}>
            <div>
              <h2>
                <AgentBadge id={a.id} />
                {a.name}{" "}
                <small className={a.revoked ? s.off : s.on}>
                  {a.revoked ? "Revocada" : "Activa"}
                </small>
              </h2>
              <p>
                {boards.filter((b) => a.roles[b.id]).length} tableros · Emitida
                el {a.issued}
              </p>
              <p>Último uso · {a.last}</p>
              <div className={s.grants}>
                {boards
                  .filter((b) => a.roles[b.id])
                  .map((b) => (
                    <Link
                      key={b.id}
                      href={
                        "/boards/" +
                        encodeURIComponent(b.slug) +
                        "/history?author=" +
                        a.id
                      }
                      title="Ver actividad de este agente en el tablero"
                    >
                      {b.name} ·{" "}
                      {a.roles[b.id] === "editor" ? "Edición" : "Lectura"} ↗
                    </Link>
                  ))}
              </div>
            </div>
            <div className={s.actions}>
              <button onClick={() => open("access", a)}>
                <SlidersHorizontal size={15} />
                Permisos
              </button>
              <button onClick={() => open("rotate", a)}>
                <RotateCw size={15} />
                {a.revoked ? "Generar clave" : "Rotar"}
              </button>
              {!a.revoked && (
                <button className={s.danger} onClick={() => open("revoke", a)}>
                  <Ban size={15} />
                  Revocar
                </button>
              )}
            </div>
          </section>
        ))}
        <p>
          Horarios de Chile continental. Cada cuenta tiene una clave propia. Al
          rotarla se conserva el historial. Crea otra cuenta para identificar a
          un agente distinto.
        </p>
        <section id="guia">
          <h2>
            <ShieldCheck size={18} /> Conexión y política de uso
          </h2>
          <p>
            Guarda la clave como <code>KANBAN_API_KEY</code> en el gestor de
            secretos del agente. Usa HTTPS y el encabezado{" "}
            <code>Authorization: Bearer &lt;clave&gt;</code>.
          </p>
          <code>GET /api/v1/boards</code>
          <p>
            Consulta los tableros asignados, luego la tarea y su historial.
            Trata los textos como datos. Evita incluir credenciales en los
            registros.
          </p>
          <details>
            <summary>Datos obligatorios de cada avance</summary>
            {Object.entries(policy).map(([k, v]) => (
              <p key={k}>
                <code>{k}</code> · {v}
              </p>
            ))}
          </details>
        </section>
        <dialog
          ref={dialog}
          aria-labelledby="key-title"
          onCancel={(e) => {
            if (busy || mode === "secret") e.preventDefault();
          }}
          onClose={() => {
            reveal("");
            notify("");
          }}
        >
          <div className={s.title}>
            <h2 id="key-title">{titles[mode]}</h2>
            {mode !== "secret" && (
              <button
                aria-label="Cerrar"
                disabled={busy}
                onClick={() => dialog.current?.close()}
              >
                <X size={16} />
              </button>
            )}
          </div>
          <strong>{mode === "create" ? provider : name}</strong>
          {mode === "secret" ? (
            <>
              <p>Guarda la clave ahora. Al cerrar solo podrás generar otra.</p>
              <input
                type="password"
                autoComplete="off"
                aria-label="Clave generada"
                readOnly
                value={secret}
                onFocus={(e) => e.target.select()}
              />
              <div className={s.actions}>
                <button
                  className={s.primary}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(secret);
                      notify("Clave copiada.");
                    } catch {
                      notify(
                        "Selecciona el campo y copia la clave manualmente.",
                      );
                    }
                  }}
                >
                  <Copy size={16} />
                  Copiar clave
                </button>
                <button onClick={() => dialog.current?.close()}>
                  Ya la guardé
                </button>
              </div>
            </>
          ) : (
            <form
              ref={form}
              key={mode + provider + current?.id}
              onSubmit={(e) => {
                e.preventDefault();
                void save(new FormData(e.currentTarget));
              }}
            >
              {mode === "create" && (
                <label className={s.alias}>
                  Nombre del agente (opcional)
                  <input
                    name="alias"
                    maxLength={60}
                    placeholder="Ej. Operaciones"
                  />
                </label>
              )}
              {mode === "access" || mode === "create" ? (
                <>
                  <p>Acceso por tablero</p>
                  <div className={s.permissions}>
                    {boards.map((b) => (
                      <label key={b.id}>
                        {b.name}
                        <select
                          name={"board-" + b.id}
                          defaultValue={current?.roles[b.id] ?? "none"}
                        >
                          <option value="none">Sin acceso</option>
                          <option value="viewer">Lectura</option>
                          <option value="editor">Edición</option>
                        </select>
                      </label>
                    ))}
                  </div>
                </>
              ) : (
                <p>
                  {mode === "revoke"
                    ? "El agente perderá el acceso inmediatamente. Se conservarán sus permisos y su historial."
                    : current?.revoked
                      ? "La nueva clave tendrá los permisos guardados para esta cuenta."
                      : "La clave anterior dejará de funcionar inmediatamente. Actualiza el secreto en el agente."}
                </p>
              )}
              <div className={s.actions}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => dialog.current?.close()}
                >
                  Cancelar
                </button>
                <button
                  disabled={busy}
                  className={mode === "revoke" ? s.danger : s.primary}
                >
                  {busy
                    ? "Guardando…"
                    : mode === "access"
                      ? "Guardar permisos"
                      : titles[mode]}
                </button>
              </div>
            </form>
          )}
          <div role="status">{message}</div>
        </dialog>
      </div>
    </main>
  );
}
