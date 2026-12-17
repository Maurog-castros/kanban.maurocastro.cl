"use client";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import type { SharedMessage } from "@/lib/board-chat";
import { sharedChat } from "./chat-actions";
import s from "./chat.module.css";

export function SharedChat({
  slug,
  userId,
  bot,
}: {
  slug: string;
  userId: number;
  bot: boolean;
}) {
  const [messages, setMessages] = useState<SharedMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [writable, setWritable] = useState<boolean>();
  const [error, setError] = useState("");
  const [failed, setFailed] = useState(false);
  const feed = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const latest = messages.at(-1)?.id;

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const data = await sharedChat(slug);
        if (!active) return;
        setFailed(false);
        setWritable("canWrite" in data && !!data.canWrite);
        setMessages((old) =>
          (old.at(-1)?.id ?? 0) > (data.messages.at(-1)?.id ?? 0)
            ? old
            : data.messages,
        );
      } catch {
        if (active) {
          setFailed(true);
          setMessages([]);
          setWritable(undefined);
        }
      } finally {
        if (active) timer = setTimeout(refresh, 10000);
      }
    }
    void refresh();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [slug]);
  useEffect(() => {
    if (feed.current && follow.current)
      feed.current.scrollTop = feed.current.scrollHeight;
  }, [latest]);
  async function send() {
    const text = input.trim();
    if (!text || busy || !writable) return;
    setBusy(true);
    setError("");
    try {
      const result = await sharedChat(
        slug,
        text,
        bot && /^@iamiko(?:\s|$)/i.test(text),
      );
      follow.current = true;
      setMessages((old) =>
        [
          ...new Map(
            [...old, ...result.messages].map((m) => [m.id, m]),
          ).values(),
        ]
          .sort((a, b) => a.id - b.id)
          .slice(-80),
      );
      setInput("");
    } catch {
      setError(
        "No se confirmó el envío. Revisa el historial antes de reintentar.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div
        className={s.feed}
        role="log"
        ref={feed}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current =
            el.scrollHeight - el.clientHeight - el.scrollTop < 48;
        }}
      >
        <p>
          Los miembros y agentes del tablero pueden leer estos mensajes. Se
          guardan los envíos y se muestran los últimos 80.
        </p>
        {bot && (
          <p>Escribe @iamiko para consultar el tablero sin Gmail ni GitHub.</p>
        )}
        {failed ? (
          <p role="alert">No se pudo consultar el chat.</p>
        ) : writable === undefined ? (
          <p>Cargando…</p>
        ) : (
          !messages.length && <p>Aún no hay mensajes.</p>
        )}
        {messages.map((m) => (
          <div className={s.bubble} key={m.id} data-own={m.authorId === userId}>
            <b>
              {m.kind === "fallback" ? "Sistema" : m.author}{" "}
              <small>
                ·{" "}
                {new Date(m.at).toLocaleString("es-CL", {
                  dateStyle: "short",
                  timeStyle: "short",
                })}
              </small>
            </b>
            {m.text}
          </div>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {writable === false ? (
        <p>Solo lectura</p>
      ) : (
        <form
          className={s.composer}
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <textarea
            aria-label="Mensaje del tablero"
            rows={2}
            maxLength={1200}
            placeholder="Mensaje para el tablero…"
            value={input}
            disabled={busy || !writable}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (
                e.key === "Enter" &&
                !e.shiftKey &&
                !e.nativeEvent.isComposing
              ) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <button
            disabled={busy || !writable || !input.trim()}
            aria-label="Enviar al tablero"
          >
            {busy ? "…" : <Send size={18} />}
          </button>
        </form>
      )}
    </>
  );
}
