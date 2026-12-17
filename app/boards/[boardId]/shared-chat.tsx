"use client";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import type { SharedMessage } from "@/lib/board-chat";
import { MessageTime } from "./message-time";
import { sharedChat } from "./chat-actions";
import s from "./chat.module.css";

function merge(old: SharedMessage[], page: SharedMessage[]) {
  return [...new Map([...old, ...page].map((m) => [m.id, m])).values()].sort(
    (a, b) => a.id - b.id,
  );
}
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
  const [before, setBefore] = useState<number>();
  const [loading, setLoading] = useState(false);
  const prepend = useRef(0);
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
    let initial = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      try {
        const data = await sharedChat(slug);
        if (!active) return;
        setFailed(false);
        setWritable("canWrite" in data && !!data.canWrite);
        if (initial || !data.hasMore) {
          setBefore(data.hasMore ? data.messages[0]?.id : undefined);
          initial = false;
        }
        setMessages((old) =>
          data.hasMore ? merge(old, data.messages) : data.messages,
        );
      } catch {
        if (active) {
          setFailed(true);
          initial = true;
          setBefore(undefined);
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
  useEffect(() => {
    if (feed.current && prepend.current) {
      feed.current.scrollTop += feed.current.scrollHeight - prepend.current;
      prepend.current = 0;
    }
  }, [messages]);
  async function older() {
    if (!before || loading) return;
    setLoading(true);
    try {
      const page = await sharedChat(slug, undefined, false, before);
      prepend.current = feed.current?.scrollHeight ?? 0;
      setMessages((old) => merge(old, page.messages));
      setBefore(page.hasMore ? page.messages[0]?.id : undefined);
      setError("");
    } catch {
      setError("No se pudo cargar el historial.");
    } finally {
      setLoading(false);
    }
  }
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
      setMessages((old) => merge(old, result.messages));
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
        {failed ? (
          <p role="alert">No se pudo consultar el chat.</p>
        ) : writable === undefined ? (
          <p>Cargando…</p>
        ) : null}
        {before && (
          <button onClick={older} disabled={loading}>
            Ver mensajes anteriores
          </button>
        )}
        {messages.map((m) => (
          <div className={s.bubble} key={m.id} data-own={m.authorId === userId}>
            <b>
              {m.kind === "fallback" ? "Sistema" : m.author}{" "}
              <MessageTime at={m.at} />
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
