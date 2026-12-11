import Link from "next/link";

export function ComingSoon({ title, description }: { title: string; description: string }) {
  return (
    <main style={{ minHeight: "100svh", display: "grid", placeItems: "center", padding: "1.5rem", background: "#0c111c", color: "#edf2f9" }}>
      <section style={{ width: "min(100%, 34rem)", padding: "2.5rem", border: "1px solid #2e3a50", borderRadius: "1rem", background: "#131b28", textAlign: "center" }}>
        <p style={{ color: "#69a8ff", fontSize: ".75rem", fontWeight: 850, letterSpacing: ".14em" }}>PRÓXIMA INTERFAZ</p>
        <h1 style={{ margin: ".5rem 0 1rem", fontSize: "clamp(2rem, 6vw, 3rem)" }}>{title}</h1>
        <p style={{ color: "#95a2b6", lineHeight: 1.6 }}>{description}</p>
        <Link href="/boards" style={{ display: "inline-flex", minHeight: "2.8rem", alignItems: "center", marginTop: "1rem", padding: ".5rem 1rem", borderRadius: ".6rem", color: "#081321", background: "#78b0ff", fontWeight: 800, textDecoration: "none" }}>Volver a tableros</Link>
      </section>
    </main>
  );
}
