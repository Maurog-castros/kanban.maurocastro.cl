"use client";

import { useId, useRef, useState } from "react";
import { CheckCircle2, Circle, Lock, X } from "lucide-react";
import Markdown from "react-markdown";
import type { Detail } from "@/lib/board";
import { colors } from "@/lib/labels";
import { labelNames } from "./filters";

type Props = Pick<Detail, "labels" | "checks" | "start"> & {
  title: string;
  description: string;
  lane: string;
  completed: boolean;
  due: string | null;
  time?: string;
};

export default function PublicCard({
  title, description, lane, completed, due, start, time, labels, checks,
}: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const [open, setOpen] = useState(false);

  return (
    <>
      <article>
        <button type="button" aria-haspopup="dialog" aria-label={"Ver detalles de " + title}
          onClick={() => {
            setOpen(true);
            modal.current?.showModal();
          }}>
          <strong>{completed && "✓ "}{title}</strong>
          {description && <span className="publicPreview">{description}</span>}
          {due && <small>Vence el {due}</small>}
        </button>
      </article>
      <dialog className="publicDetail" ref={modal} aria-labelledby={heading}
        onClose={() => setOpen(false)}
        onClick={event => {
          if (event.target === event.currentTarget) modal.current?.close();
        }}>
        <div>
          <div className="publicHeading">
            <Lock size={15}/> Solo lectura · {lane}
            <button type="button" aria-label="Cerrar detalle" onClick={() => modal.current?.close()}><X size={20}/></button>
          </div>
          {open && <>
            <h2 id={heading}>{title}</h2>
            <div className="publicFacts">
              <span>{completed ? "✓ Completada" : "Pendiente"}</span>
              {start && <span>Inicio · {start.split("-").reverse().join("/")}</span>}
              {due && <span>Vence · {due} {time}</span>}
              {labels.map(i => colors[i] && <span key={i} style={{ background: colors[i] }}>{labelNames[i]}</span>)}
            </div>
            <h3>Descripción</h3>
            <Markdown skipHtml disallowedElements={["img"]} components={{
              a: props => <a href={props.href} target="_blank" rel="noopener noreferrer">{props.children}</a>,
            }}>{description || "Sin descripción."}</Markdown>
            {checks.map(({name, items}, index) => {
              const count = items.filter(item => item.done).length;
              return <div key={index}>
                <h3>{name} · {count}/{items.length}</h3>
                {items.length > 0 && <progress aria-label={name} value={count} max={items.length}/>}
                {items.map(({text, done}, i) =>
                  <div className="publicItem" key={i}>
                    {done ? <CheckCircle2 aria-label="Completada" color="#55d6a0"/> : <Circle aria-label="Pendiente"/>}
                    {done ? <s>{text}</s> : text}
                  </div>)}
              </div>;
            })}
          </>}
        </div>
      </dialog>
    </>
  );
}
