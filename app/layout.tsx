import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Iniciar sesión | Mi Kanban",
  description: "Accede de forma segura a tu espacio de trabajo Kanban.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="es">
      <body>{children}</body>
    </html>
  );
}
