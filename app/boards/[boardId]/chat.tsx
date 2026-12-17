"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Mail, Send, X } from "lucide-react";
import { signIn } from "next-auth/react";
import { participant, mentionStart } from "@/lib/chat";
import type { BoardMember, Lane } from "@/lib/board";
import { chat, connectGitHub, upcomingMeetings } from "./chat-actions";
import { SharedChat } from "./shared-chat";
import { runMailJob } from "./mail-job";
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
  const first = members.some((m) => m.agentId === participant.id)
    ? participant.handle
    : undefined;
  const [shared, setShared] = useState(false);
  const [reminders, setReminders] = useState(false);
  const [meeting, setMeeting] = useState("");
  const [cursor, setCursor] = useState(-1);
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
  const showMeeting = useEffectEvent((text: string) => {
    if (text && text !== meeting) markNew();
    setMeeting(text);
  });
  useEffect(() => {
    if (!reminders) return;
    let active = true;
    async function poll() {
      try {
        const result = await upcomingMeetings();
        if (active) showMeeting(result.text);
      } catch {
        if (active) showMeeting("No se pudo verificar Calendar.");
      }
    }
    void poll();
    const timer = setInterval(poll, 60000);
    return () => { active = false; clearInterval(timer); };
  }, [reminders]);
  const [retry, setRetry] = useState(0);
  const [jobNotice, setJobNotice] = useState("");
  const receiveJob = useEffectEvent(
    (result: Awaited<ReturnType<typeof runMailJob>>) => {
      if (!result) return;
      if (result.lists) update(result.lists);
      if (result.connect) setMail({ connect: true, items: [] });
      setJobNotice(result.notice || "");
      if (result.receipt) {
        const text = result.receipt;
        setMessages((old) =>
          old.some((m) => m.text === text)
            ? old
            : [...old, { from: participant.handle, text }],
        );
      }
      if (!open) notify(true);
    },
  );
  useEffect(() => {
    if (!first) return;
    let active = true;
    runMailJob(slug)
      .then((result) => {
        if (active) receiveJob(result);
      })
      .catch(() => {
        if (active)
          setJobNotice(
            "No se pudo comprobar la actualización de Gmail. Revisa la conexión.",
          );
      });
    return () => {
      active = false;
    };
  }, [first, slug, retry]);
  useEffect(() => {
    if (open && !shared) {
      field.current?.focus();
      notify(false);
    }
  }, [open, notify, shared]);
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
    if (busy || !text || !first) return;
    setCursor(-1);
    if (!prior) {
      add({ from: "Tú", text });
      setInput("");
    } else setMessages((old) => old.filter((x) => x !== prior));
    const handle = first;
    setBusy(true);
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
    setBusy(false);
    field.current?.focus();
  }
  function insert(value: string) {
    setCursor(-1);
    setInput(value);
    field.current?.focus();
  }
  const start = first && cursor >= 0 ? mentionStart(input, cursor) : -1;
  function complete() {
    if (start < 0 || !first) return;
    const prefix = input.slice(0, start) + first + " ";
    insert(prefix + input.slice(cursor).replace(/^\w* */, ""));
    requestAnimationFrame(() =>
      field.current?.setSelectionRange(prefix.length, prefix.length),
    );
  }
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
        <button aria-pressed={!shared} onClick={() => setShared(false)}>Privado</button>
        <button aria-pressed={shared} onClick={() => setShared(true)}>Tablero</button>
        {!shared && (
        <button
          style={{ marginLeft: "auto" }}
          aria-expanded={connections}
          onClick={() => showConnections(!connections)}
        >
          Conexiones
        </button>
        )}
        <button aria-label="Cerrar chat" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {shared ? (open && <SharedChat key={slug} slug={slug} userId={userId} bot={!!first} />) : <>
      {connections && (
        <div className={s.connections}>
          <button onClick={() => signIn("google", { callbackUrl: location.href }, {
            scope: "openid email profile https://www.googleapis.com/auth/calendar.events.readonly",
            include_granted_scopes: "true",
            access_type: "offline",
            prompt: "consent",
          })}>Conectar Google Calendar · lectura</button>
          <label>
            <input type="checkbox" checked={reminders} onChange={e => setReminders(e.target.checked)} />
            Avisar 15 min antes mientras esté abierto el tablero
          </label>
          <button
            onClick={() =>
              signIn(
                "google",
                { callbackUrl: location.href },
                {
                  scope:
                    "openid email profile https://www.googleapis.com/auth/gmail.readonly",
                  include_granted_scopes: "true",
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
      <div className={s.feed} ref={log} role="log">
        {!first ? (
          <p>Asigna IAmiko al tablero para empezar.</p>
        ) : (
          <>
            <p>IAmiko responde a todos tus mensajes. La mención es opcional.</p>
            <div className={s.tools}>
              {[
                "¿Qué vence hoy?",
                "Revisa mi agenda de hoy",
                "Analiza los pendientes",
                "Últimos cambios",
                "Revisa mi correo",
              ].map((q) => (
                <button key={q} onClick={() => insert(q)}>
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
        {jobNotice && (
          <div role="status">
            <p>{jobNotice}</p>
            <button
              onClick={() => {
                setJobNotice("Consultando…");
                setRetry((n) => n + 1);
              }}
              disabled={jobNotice === "Consultando…"}
            >
              Reintentar
            </button>
          </div>
        )}
      </div>
      {first && (
        <div className={s.mail}>
          {reminders && meeting && <p role="status" style={{whiteSpace:"pre-line"}}>Calendar · {meeting}</p>}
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
                      include_granted_scopes: "true",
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
        className={s.composer}
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        {start >= 0 && (
          <div
            className={s.suggestions}
            role="listbox"
            id="chat-agents"
            aria-label="Participantes"
          >
            <button
              id="chat-iamiko"
              type="button"
              role="option"
              aria-selected="true"
              onMouseDown={(e) => e.preventDefault()}
              onClick={complete}
            >
              {first}
              <small>Enter ↵</small>
            </button>
          </div>
        )}
        <textarea
          disabled={!first}
          aria-autocomplete="list"
          aria-controls={start >= 0 ? "chat-agents" : undefined}
          aria-activedescendant={start >= 0 ? "chat-iamiko" : undefined}
          rows={1}
          ref={field}
          aria-label="Mensaje"
          maxLength={1200}
          placeholder="Escribe a IAmiko…"
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setCursor(e.target.selectionStart);
          }}
          onClick={(e) => setCursor(e.currentTarget.selectionStart)}
          onKeyUp={(e) => {
            if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key))
              setCursor(e.currentTarget.selectionStart);
          }}
          onKeyDown={(e) => {
            if (
              start >= 0 &&
              !e.nativeEvent.isComposing &&
              !e.shiftKey &&
              ["Enter", "Tab", "Escape"].includes(e.key)
            ) {
              e.preventDefault();
              e.stopPropagation();
              if (e.key === "Escape") setCursor(-1);
              else complete();
              return;
            }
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
      </>}
    </aside>
  );
}
