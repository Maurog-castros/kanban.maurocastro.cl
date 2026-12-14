"use client";

import { useRef } from "react";
import { useFormStatus } from "react-dom";
import { ArrowRight, X } from "lucide-react";
import { createBoard } from "../boards/actions";
import colors from "../boards/dashboard.module.css";
import s from "./templates.module.css";
import type { BoardTemplate } from "@/lib/templates";

function Submit() {
  const { pending } = useFormStatus();
  return <button disabled={pending}>{pending ? "Creando…" : "Crear tablero"}</button>;
}

export function TemplateCard({ template }: { template: BoardTemplate }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { id, name, summary, lists, palette } = template;
  const count = lists.reduce((total, list) => total + list.length - 1, 0);
  return (
    <article className={s.card}>
      <div className={colors[palette]}>
        <h2>{name}</h2>
        <small>{lists.length} listas · {count} tarjetas de ejemplo</small>
      </div>
      <p>{summary}</p>
      <ol>{lists.map(([title]) => <li key={title}>{title}</li>)}</ol>
      <button onClick={() => dialog.current?.showModal()}>Usar plantilla <ArrowRight size={16} /></button>
      <dialog ref={dialog} aria-labelledby={id}>
        <button className={s.close} aria-label="Cerrar" onClick={() => dialog.current?.close()}><X /></button>
        <h2 id={id}>{name}</h2>
        <form action={createBoard}>
          <input type="hidden" name="template" value={id} />
          <label>Nombre del tablero
            <input name="name" defaultValue={name} required pattern=".*\S.*" maxLength={160} autoFocus />
          </label>
          <details>
            <summary>Ver listas y tarjetas</summary>
            {lists.map(([title, ...cards]) => (
              <section key={title}><strong>{title}</strong>
                {cards.map(card => <div key={card}>{card}</div>)}
              </section>
            ))}
          </details>
          <label><input type="checkbox" name="examples" defaultChecked /> Incluir tarjetas de ejemplo</label>
          <Submit />
        </form>
      </dialog>
    </article>
  );
}
