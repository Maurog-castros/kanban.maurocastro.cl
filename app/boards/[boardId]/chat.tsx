"use client";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, Mail, Settings, Trash2, Send, X } from "lucide-react";
import { signIn } from "next-auth/react";
import { participant, mentionStart } from "@/lib/chat";
import type { BoardMember, Lane } from "@/lib/board";
import { scopes, type Service } from "@/lib/google-grants";
import { MessageTime } from "./message-time";
import {
  clearChat,
  privateHistory,
  chat,
  connectGitHub,
  upcomingMeetings,
  googleConnection,
} from "./chat-actions";
import { SharedChat } from "./shared-chat";
import { runMailJob } from "./mail-job";
import s from "./chat.module.css";

type Result = Awaited<ReturnType<typeof chat>>;
type Message = {
  from: string;
  text: string;
  request?: string;
  formatted?: boolean;
  at: number;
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
  const mailDialog = useRef<HTMLDialogElement>(null);
  const [shared, setShared] = useState(false);
  const [reminders, setReminders] = useState(false);
  const [meeting, setMeeting] = useState("");
  const [cursor, setCursor] = useState(-1);
  const [connections, showConnections] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState("");
  const [receipt, setReceipt] = useState("");
  const [revision, setRevision] = useState(0);
  const canClear =
    !shared || members.some((m) => m.id === userId && m.role === "owner");
  function leaveSettings() {
    setClearError("");
    showConnections(false);
  }
  async function erase() {
    const warning = shared
      ? "¿Borrar todo el chat del tablero para todos los miembros? No se puede deshacer."
      : "¿Borrar todo tu historial privado de este tablero? No se puede deshacer.";
    if (clearing || !canClear || !window.confirm(warning)) return;
    setClearing(true);
    try {
      await clearChat(slug, shared ? "shared" : "private");
      if (shared) setRevision((r) => r + 1);
      else {
        setMessages([]);
        setBefore(undefined);
        setHistoryError("");
        setUnsaved(false);
        setMail(undefined);
      }
      leaveSettings();
    } catch {
      setClearError("No se pudo confirmar el borrado. Revisa el historial.");
    } finally {
      setClearing(false);
    }
  }
  const [status, setStatus] = useState("");
  const [messages, setMessages] = useState<Message[]>([]),
    [input, setInput] = useState(""),
    [busy, setBusy] = useState(false);
  const [before, setBefore] = useState<number>();
  const [loading, setLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [unsaved, setUnsaved] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const prepend = useRef(0);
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
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [reminders]);
  const [retry, setRetry] = useState(0);
  const [jobNotice, setJobNotice] = useState("");
  const receiveJob = useEffectEvent(
    (result: Awaited<ReturnType<typeof runMailJob>>) => {
      if (!result) return;
      if (result.lists) update(result.lists);
      if (result.connect) setMail({ connect: true, items: [] });
      setJobNotice(result.notice || "");
      if (result.receipt) setReceipt(result.receipt);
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
    if (!open || shared || loaded) return;
    let active = true;
    privateHistory(slug)
      .then((page) => {
        if (!active) return;
        setLoaded(true);
        setMessages((old) =>
          [...page.messages, ...old].sort((a, b) => a.at - b.at),
        );
        setBefore(page.before);
        setHistoryError("");
      })
      .catch(() => {
        if (active)
          setHistoryError(
            "No se pudo cargar el historial. Cierra y abre el chat para reintentar.",
          );
      });
    return () => {
      active = false;
    };
  }, [slug, open, shared, loaded]);
  async function older() {
    if (!before || loading) return;
    setLoading(true);
    try {
      const page = await privateHistory(slug, before);
      prepend.current = log.current?.scrollHeight ?? 0;
      setMessages((old) => [...page.messages, ...old]);
      setBefore(page.before);
      setHistoryError("");
    } catch {
      setHistoryError("No se pudieron cargar los mensajes anteriores.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    if (open && !shared && !connections) {
      field.current?.focus();
      notify(false);
    }
  }, [open, notify, shared, connections]);
  useEffect(() => {
    const feed = log.current;
    if (!feed || !open || !messages.length) return;
    if (prepend.current) {
      feed.scrollTop += feed.scrollHeight - prepend.current;
      prepend.current = 0;
      return;
    }
    const last = feed.lastElementChild;
    if (last && last.clientHeight > feed.clientHeight) {
      feed.scrollTop +=
        last.getBoundingClientRect().top - feed.getBoundingClientRect().top;
    } else {
      feed.scrollTop = feed.scrollHeight;
    }
  }, [messages, open, busy, shared, connections]);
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
  function add(m: Omit<Message, "at">) {
    setMessages((old) => [...old, { ...m, at: Date.now() }]);
  }
  async function send(prior?: Message) {
    const text = prior?.request || input.trim();
    if (!loaded || busy || !text || !first) return;
    setCursor(-1);
    if (!prior) {
      add({ from: "Tú", text });
      setInput("");
    } else setMessages((old) => old.filter((x) => x !== prior));
    const handle = first;
    setBusy(true);
    try {
      const turns = messages
        .filter((m) => m.from === handle && m.formatted)
        .slice(-4)
        .map((m) => ({ question: m.request, answer: m.text }));
      const r = await chat(slug, text, handle, prior?.preview, turns);
      if (r.unsaved) setUnsaved(true);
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
        formatted: !!r.engine,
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
  const [checking, setChecking] = useState(false);
  const [googleStatus, setGoogleStatus] = useState("");
  function connectButton(service: Service) {
    const label = service === "gmail" ? "Gmail" : "Google Calendar";
    return (
      <button
        disabled={checking}
        onClick={async () => {
          setChecking(true);
          setGoogleStatus("Comprobando acceso...");
          try {
            const state = await googleConnection(service);
            if (state === "connected") {
              setGoogleStatus(label + " ya tiene acceso de lectura.");
              if (service === "gmail" && mail?.connect) setMail(undefined);
              return;
            }
            await signIn(
              "google",
              { callbackUrl: location.href },
              {
                scope: "openid email profile " + scopes[service],
                include_granted_scopes: "true",
                access_type: "offline",
                ...(state === "renew" ? { prompt: "consent" } : {}),
              },
            );
          } catch {
            setGoogleStatus(
              "No se pudo comprobar el acceso. Intenta nuevamente.",
            );
          } finally {
            setChecking(false);
          }
        }}
      >
        Conectar {label} · lectura
      </button>
    );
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
        if (e.key !== "Escape") return;
        if (connections) leaveSettings();
        else close();
      }}
    >
      <div className={s.row}>
        {connections && (
          <button
            className={s.icon}
            aria-label="Volver al chat"
            disabled={clearing}
            onClick={leaveSettings}
          >
            <ArrowLeft size={18} />
          </button>
        )}
        <strong>
          {connections
            ? "Configuración"
            : shared
              ? "Chat del tablero"
              : "Chat privado"}
        </strong>
        {!connections && (
          <button
            className={s.icon}
            title="Configuración del chat"
            aria-label="Configuración del chat"
            onClick={() => showConnections(true)}
          >
            <Settings size={18} />
          </button>
        )}
        <button
          className={s.icon}
          aria-label="Cerrar chat"
          onClick={() => {
            leaveSettings();
            close();
          }}
        >
          <X size={18} />
        </button>
      </div>
      {connections && (
        <div className={s.connections}>
          <h3>Conversación</h3>
          <div className={s.tools}>
            <button
              disabled={clearing}
              aria-pressed={!shared}
              onClick={() => {
                setShared(false);
                leaveSettings();
              }}
            >
              Privado
            </button>
            <button
              disabled={clearing}
              aria-pressed={shared}
              onClick={() => {
                setShared(true);
                leaveSettings();
              }}
            >
              Tablero
            </button>
          </div>
          {shared && (
            <p>
              Los miembros y agentes del tablero pueden leer los mensajes.
              Escribe @iamiko para consultar el tablero.
            </p>
          )}
          {canClear && (
            <button
              className={s.erase}
              disabled={clearing || busy || loading || (!shared && !loaded)}
              onClick={erase}
            >
              <Trash2 size={15} />
              {shared
                ? "Borrar todo el chat del tablero"
                : "Borrar todo el chat privado"}
            </button>
          )}
          {clearError && <p role="alert">{clearError}</p>}
          {!shared && (
            <>
              <h3>Conexiones y avisos</h3>
              {connectButton("calendar")}
              <label>
                <input
                  type="checkbox"
                  checked={reminders}
                  onChange={(e) => setReminders(e.target.checked)}
                />
                Avisar 15 min antes mientras esté abierto el tablero
              </label>
              {connectButton("gmail")}
              <label>
                <input
                  type="checkbox"
                  checked={watch}
                  onChange={(e) => setWatch(e.target.checked)}
                />{" "}
                Revisar Gmail cada 5 minutos
              </label>
              {failed && <p>Gmail no disponible.</p>}
              {receipt && (
                <details>
                  <summary>Última actualización de Gmail</summary>
                  {receipt}
                </details>
              )}
              {googleStatus && <p role="status">{googleStatus}</p>}
              <p>
                GitHub privado ·{" "}
                <a
                  href="https://github.com/settings/personal-access-tokens/new"
                  target="_blank"
                  rel="noreferrer"
                >
                  Crear token fine-grained
                </a>{" "}
                con lectura de Issues y Pull requests en los repositorios
                elegidos.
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
                onClick={async () =>
                  setStatus(await connectGitHub(new FormData()))
                }
              >
                Desconectar GitHub
              </button>
              <p role="status">{status}</p>
              Al pedir correo o GitHub, el modelo recibe extractos de los
              resultados.
            </>
          )}
        </div>
      )}
      <div className={s.dialogue} hidden={connections}>
        {shared ? (
          open && (
            <SharedChat
              key={revision}
              slug={slug}
              userId={userId}
              bot={!!first}
            />
          )
        ) : (
          <>
            <div className={s.feed} ref={log} role="log">
              {!first && <p>Asigna IAmiko al tablero para empezar.</p>}
              {!loaded && !historyError && <p>Cargando historial…</p>}
              {before && (
                <button disabled={loading} onClick={older}>
                  Ver mensajes anteriores
                </button>
              )}
              {historyError && <p role="alert">{historyError}</p>}
              {messages.map((m, i) => (
                <div key={i} className={s.bubble} data-own={m.from === "Tú"}>
                  <b>
                    {m.from}
                    <MessageTime at={m.at} />
                  </b>
                  {m.formatted
                    ? m.text
                        .split(/(\*\*[^*\n]+\*\*)/g)
                        .map((part, i) =>
                          i % 2 ? (
                            <strong key={i}>{part.slice(2, -2)}</strong>
                          ) : (
                            part
                          ),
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
                      <button
                        disabled={busy || disabled}
                        onClick={() => send(m)}
                      >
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
              {unsaved && (
                <p role="alert">
                  Una respuesta no pudo guardarse en el historial.
                </p>
              )}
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
            {first && ((reminders && meeting) || !!mail?.items.length) && (
              <div className={s.mail}>
                {reminders && meeting && (
                  <p role="status" style={{ whiteSpace: "pre-line" }}>
                    Calendar · {meeting}
                  </p>
                )}
                {open && !!mail?.items.length && (
                  <>
                    <button
                      type="button"
                      className={s.mailLink}
                      aria-haspopup="dialog"
                      onClick={() => mailDialog.current?.showModal()}
                    >
                      <Mail size={14} aria-hidden /> Ver más detalles
                    </button>
                    <dialog
                      ref={mailDialog}
                      className={s.mailDialog}
                      aria-labelledby="gmail-results-title"
                      onKeyDown={(event) => event.stopPropagation()}
                      onClick={(event) => {
                        if (event.target === event.currentTarget) event.currentTarget.close();
                      }}
                    >
                      <header>
                        <h2 id="gmail-results-title">Correos de Gmail ({mail.items.length})</h2>
                        <button
                          className={s.icon}
                          type="button"
                          aria-label="Cerrar detalles de Gmail"
                          onClick={() => mailDialog.current?.close()}
                        >
                          <X size={18} />
                        </button>
                      </header>
                      <div className={s.mailResults}>
                        {mail.items.map((m) => (
                          <a
                            key={m.id}
                            target="_blank"
                            rel="noopener noreferrer"
                            href={"https://mail.google.com/mail/u/0/#all/" + encodeURIComponent(m.id)}
                          >
                            <span>
                              <small>{new Date(m.at).toLocaleDateString("es-CL", { timeZone: "America/Santiago" })}</small>
                              <strong>{m.subject}</strong>
                              {m.title && <span>{m.title}</span>}
                            </span>
                            <ExternalLink size={15} aria-label="Abrir en Gmail" />
                          </a>
                        ))}
                      </div>
                    </dialog>
                  </>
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
                  if (
                    ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)
                  )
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
              <button
                disabled={!loaded || busy || !input.trim()}
                aria-label="Enviar"
              >
                <Send size={18} />
              </button>
            </form>
          </>
        )}
      </div>
    </aside>
  );
}
