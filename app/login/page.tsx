import { GoogleSignIn } from "./google-sign-in";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSafeSession } from "@/lib/session";

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <i />
      <i />
      <i />
    </span>
  );
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string }> }) {
  const session = await getSafeSession();
  const requested = (await searchParams).callbackUrl;
  const callbackUrl = requested?.startsWith("/") && !requested.startsWith("//") ? requested : "/boards";

  if (session?.user?.email) {
    redirect(callbackUrl);
  }

  const oauthConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.NEXTAUTH_SECRET,
  );

  return (
    <main className="login-shell">
      <section className="visual-panel" aria-label="Organiza tu trabajo con claridad">
        <div className="visual-copy">
          <p className="eyebrow">TU ESPACIO DE TRABAJO</p>
          <h2>Todo lo importante, en movimiento.</h2>
          <p>Ordena tus ideas, enfócate en lo que sigue y celebra cada avance.</p>
        </div>
        <div className="board-art" aria-hidden="true">
          <div className="art-orbit orbit-one" />
          <div className="art-orbit orbit-two" />
          <div className="mini-board">
            <div className="mini-top"><span /><span /></div>
            <div className="mini-columns">
              <div><b /><b /><b /></div>
              <div><b /><b /></div>
              <div><b /><b /><b /></div>
            </div>
          </div>
          <span className="spark spark-one">✦</span>
          <span className="spark spark-two">✦</span>
        </div>
      </section>

      <section className="form-panel">
        <div className="login-card">
          <Link className="brand" href="/" aria-label="Mi Kanban, inicio">
            <BrandMark />
            <span>Mi Kanban</span>
          </Link>
          <div className="heading-group">
            <p className="eyebrow dark">BIENVENIDO</p>
            <h1>Inicia sesión en tu cuenta</h1>
            <p>Usa tu cuenta de Google para entrar de forma rápida y segura.</p>
          </div>
          <GoogleSignIn configured={oauthConfigured} callbackUrl={callbackUrl} />
          <div className="trust-row">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18"><path d="M12 2 4.5 5v6.1c0 4.7 3.2 9 7.5 10.1 4.3-1.1 7.5-5.4 7.5-10.1V5L12 2Zm3.5 8.1-4.1 4.2-2.6-2.6 1.2-1.2 1.4 1.4 2.9-3 1.2 1.2Z" /></svg>
            <span>Acceso protegido mediante OAuth 2.0</span>
          </div>
          <footer>
            <a href="/privacidad">Política de privacidad</a>
            <span aria-hidden="true">•</span>
            <a href="/terminos">Términos de uso</a>
          </footer>
        </div>
      </section>
    </main>
  );
}
