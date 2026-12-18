import type { ReactNode } from "react";
import s from "./event-details.module.css";

export function EventDetails({ children }: { children: ReactNode }) {
  return (
    <details className={s.details}>
      <summary>
        <span>Ver más</span>
        <span>Ver menos</span>
      </summary>
      {children}
    </details>
  );
}
