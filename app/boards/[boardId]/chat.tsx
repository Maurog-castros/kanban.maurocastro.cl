"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Mail, Send, X } from "lucide-react";
import { signIn } from "next-auth/react";
import { handles, mentions } from "@/lib/chat";
import type { BoardMember, Lane } from "@/lib/board";
import { chat, connectGitHub } from "./chat-actions";
import s from "./chat.module.css";

type Result = Awaited<ReturnType<typeof chat>>;
type Message = {
  from: string;
  text: string;
  request?: string;
  engine?: string;
  preview?: Result["preview"];
};
export function Chat({
  slug,
  userId,
  members,
  open,
  close,
  update,
  notify,
  disabled,
}: {
  slug: string;
  userId: number;
  members: BoardMember[];
  open: boolean;
  close: () => void;
  update: (lists: Lane[]) => void;
  notify: (v: boolean) => void;
  disabled: boolean;
}) {
  const agents = handles(members.filter((m) => m.agentId));
  const [connections, showConnections] = useState(false);
  const [status, setStatus] = useState("");
  const [messages, setMessages] = useState<Message[]>([]),
    [input, setInput] = useState(""),
    [busy, setBusy] = useState(false);
  const [watch, setWatch] = useState(false),
    [mail, setMail] = useState<Result["mail"]>(),
    [failed, setFailed] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null),
    log = useRef<HTMLDivElement>(null);
  const storage = "kanban:mail:" + userId + ":" + slug;
  const markNew = useEffectEvent(() => notify(!open));
  useEffect(() => {
    if (open) {
      field.current?.focus();
      notify(false);
    }
  }, [open, notify]);
  useEffect(() => {
    const feed = log.current;
    if (!feed || !open || !messages.length) return;
    const last = feed.lastElementChild;
    if (last && last.clientHeight > feed.clientHeight) {
      feed.scrollTop +=
        last.getBoundingClientRect().top - feed.getBoundingClientRect().top;
    } else {
      feed.scrollTop = feed.scrollHeight;
    }
  }, [messages, open, busy]);
  useEffect(() => {
    if (!watch) return;
    let active = true;
    async function poll() {
      try {
        const r = await chat(slug, "", "");
        if (!active || !r.mail) return;
        setMail(r.mail);
        setFailed(false);
        if (r.mail.connect) {
          setWatch(false);
          return;
        }
        const latest = r.mail.items[0]?.id;
        if (latest && sessionStorage.getItem(storage) !== latest) {
          markNew();
          sessionStorage.setItem(storage, latest);
        }
      } catch {
        if (active) setFailed(true);
      }
    }
    void poll();
    const timer = setInterval(poll, 300000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [watch, slug, storage]);
  function add(m: Message) {
    setMessages((old) => [...old.slice(-79), m]);
  }
  async function send(prior?: Message) {
    const text = prior?.request || input.trim();
    if (busy || !text) return;
    if (!prior) {
      add({ from: "Tú", text });
      setInput("");
    } else setMessages((old) => old.filter((x) => x !== prior));
    const targets = agents.filter((a) => mentions(text).includes(a.handle));
    if (!targets.length) return;
    setBusy(true);
    for (const { handle } of targets) {
      try {
        const turns = messages
          .filter((m) => m.from === handle && m.engine)
          .slice(-4)
          .map((m) => ({ question: m.request, answer: m.text }));
        const r = await chat(slug, text, handle, prior?.preview, turns);
        if (r.lists) update(r.lists);
        if (r.mail) {
          setMail(r.mail);
          setFailed(false);
          if (r.mail.items.length)
            sessionStorage.setItem(storage, r.mail.items[0].id);
        }
        add({
          from: r.system ? "Sistema" : handle,
          text: r.text,
          request: text,
          preview: r.preview,
          engine: r.engine,
        });
      } catch {
        add({
          from: "Sistema",
          text:
            "No se pudo procesar la solicitud de " +
            handle +
            ". Revisa el acceso y vuelve a intentar.",
        });
      }
    }
    setBusy(false);
    field.current?.focus();
  }
  function insert(value: string) {
    setInput(value);
    field.current?.focus();
  }
  const first = agents[0]?.handle;
  return (
    <aside
      className={s.panel}
      hidden={!open}
      aria-label="Chat de agentes"
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
      }}
    >
      <div className={s.row}>
        <strong>Chat de agentes</strong>
        <button
          style={{ marginLeft: "auto" }}
          aria-expanded={connections}
          onClick={() => showConnections(!connections)}
        >
          Conexiones
        </button>
        <button aria-label="Cerrar chat" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {connections && (
        <div className={s.connections}>
          <button
            onClick={() =>
              signIn(
                "google",
                { callbackUrl: location.href },
                {
                  scope:
                    "openid email profile https://www.googleapis.com/auth/gmail.readonly",
                  access_type: "offline",
                  prompt: "consent",
                },
              )
            }
          >
            Conectar Gmail · lectura
          </button>
          <p>
            GitHub privado ·{" "}
            <a
              href="https://github.com/settings/personal-access-tokens/new"
              target="_blank"
              rel="noreferrer"
            >
              Crear token fine-grained
            </a>{" "}
            con lectura de Issues y Pull requests en los repositorios elegidos.
          </p>
          <form
            action={async (data) => {
              try {
                setStatus(await connectGitHub(data));
              } catch {
                setStatus("No se pudo conectar a GitHub.");
              }
            }}
          >
            <input
              aria-label="Token de GitHub"
              placeholder="github_pat_…"
              type="password"
              autoComplete="off"
              name="token"
              required
            />
            <button>Conectar</button>
          </form>
          <button
            onClick={async () => setStatus(await connectGitHub(new FormData()))}
          >
            Desconectar GitHub
          </button>
          <p role="status">{status}</p>
          Al pedir correo o GitHub, el modelo recibe extractos de los
          resultados.
        </div>
      )}
      <div className={s.tools}>
        {agents.map((a) => (
          <button
            key={a.id}
            title={a.name}
            onClick={() =>
              insert(
                input.replace(/(^|\s)@\w*$/, "$1").trimStart() +
                  (input ? " " : "") +
                  a.handle +
                  " ",
              )
            }
          >
            {a.handle}
          </button>
        ))}
      </div>
      <div className={s.feed} ref={log} role="log">
        {!first ? (
          <p>Asigna agentes al tablero para empezar.</p>
        ) : (
          <>
            <p>
              Menciona con @ para recibir respuesta. Sin mención, guardas una
              nota temporal.
            </p>
            <div className={s.tools}>
              {[
                "¿Qué vence hoy?",
                "Analiza los pendientes",
                "Últimos cambios",
                "Revisa mi correo",
              ].map((q) => (
                <button
                  key={q}
                  onClick={() =>
                    insert(
                      (agents.find((a) => mentions(input).includes(a.handle))
                        ?.handle || first) +
                        " " +
                        q,
                    )
                  }
                >
                  {q}
                </button>
              ))}
            </div>
            <details>
              <summary>Cómo actualizar una tarjeta</summary>
              {[
                "fecha Título | AAAA-MM-DD",
                "mueve Título | Lista",
                "completa Título",
                "reabre Título",
              ].map((cmd) => (
                <button key={cmd} onClick={() => insert(first + " " + cmd)}>
                  {first} {cmd}
                </button>
              ))}
            </details>
          </>
        )}
        {messages.map((m, i) => (
          <div key={i} className={s.bubble} data-own={m.from === "Tú"}>
            <b>
              {m.from}
              {m.engine && <small> · {m.engine}</small>}
            </b>
            {m.engine
              ? m.text
                  .split(/(\*\*[^*\n]+\*\*)/g)
                  .map((part, i) =>
                    i % 2 ? <strong key={i}>{part.slice(2, -2)}</strong> : part,
                  )
              : m.text.split("\n• ").map((part, index) =>
                  index ? (
                    <span className={s.entry} key={index}>
                      {part}
                    </span>
                  ) : (
                    part
                  ),
                )}
            {m.preview && (
              <div className={s.tools}>
                <button disabled={busy || disabled} onClick={() => send(m)}>
                  Aplicar cambio
                </button>
                <button
                  onClick={() =>
                    setMessages((old) => old.filter((x) => x !== m))
                  }
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        ))}
        {busy && <p>Consultando…</p>}
      </div>
      {first && (
        <div className={s.mail}>
          <label title="Revisar Gmail cada 5 minutos mientras el tablero esté abierto">
            <input
              type="checkbox"
              checked={watch}
              onChange={(e) => setWatch(e.target.checked)}
            />{" "}
            <Mail size={14} /> Avisos cada 5 min
          </label>
          {failed && <p>Gmail no disponible.</p>}
          {mail?.connect && (
            <button
              onClick={() =>
                signIn(
                  "google",
                  { callbackUrl: location.href },
                  {
                    scope:
                      "openid email profile https://www.googleapis.com/auth/gmail.readonly",
                    access_type: "offline",
                    prompt: "consent",
                  },
                )
              }
            >
              Conectar Gmail · lectura
            </button>
          )}
          {!!mail?.items.length && (
            <details open>
              <summary>{mail.items.length} coincidencias de Gmail</summary>
              {mail.items.map((m) => (
                <a
                  key={m.id}
                  target="_blank"
                  rel="noreferrer"
                  href={"https://mail.google.com/mail/u/0/#all/" + m.id}
                >
                  {new Date(m.at).toLocaleDateString("es-CL")} · {m.subject}
                  <small>{m.title}</small>
                </a>
              ))}
            </details>
          )}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <textarea
          rows={1}
          ref={field}
          aria-label="Mensaje"
          maxLength={1200}
          placeholder="Menciona a un agente con @"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button disabled={busy || !input.trim()} aria-label="Enviar">
          <Send size={18} />
        </button>
      </form>
    </aside>
  );
}
