import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { owner } from "@/lib/board";
import { templates } from "@/lib/templates";
import { TemplateCard } from "./template-card";
import styles from "./templates.module.css";

export const metadata: Metadata = {
  title: "Plantillas | Mi Kanban",
  description: "Crea un tablero a partir de listas y tarjetas de ejemplo.",
};

export default async function TemplatesPage() {
  await owner();
  return (
    <main className={styles.page}>
      <Link href="/boards"><ArrowLeft size={17} /> Volver a tableros</Link>
      <h1>Plantillas</h1>
      <p>Elige un punto de partida. Podrás editar las listas y tarjetas en tu nuevo tablero.</p>
      <div className={styles.grid}>
        {templates.map(template => <TemplateCard key={template.id} template={template} />)}
      </div>
    </main>
  );
}
