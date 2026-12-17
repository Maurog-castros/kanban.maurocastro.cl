"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";

export function GoogleSignIn({ configured, callbackUrl = "/boards" }: { configured: boolean; callbackUrl?: string }) {
  const [loading, setLoading] = useState(false);

  async function handleSignIn() {
    setLoading(true);
    await signIn("google", { callbackUrl }, { prompt: "select_account" });
    setLoading(false);
  }

  return (
    <div>
      <button
        className="google-button"
        type="button"
        onClick={handleSignIn}
        disabled={!configured || loading}
        aria-describedby={!configured ? "oauth-status" : undefined}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22">
          <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.3 3-7.3Z" />
          <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1a5.8 5.8 0 0 1-5.5-4H3.2v2.6A10 10 0 0 0 12 22Z" />
          <path fill="#FBBC05" d="M6.5 14a6 6 0 0 1 0-3.9V7.5H3.2a10 10 0 0 0 0 9.1L6.5 14Z" />
          <path fill="#EA4335" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.8A9.7 9.7 0 0 0 3.2 7.5L6.5 10A5.8 5.8 0 0 1 12 6Z" />
        </svg>
        <span>{loading ? "Conectando…" : "Continuar con Google"}</span>
      </button>
      {!configured && (
        <p className="setup-note" id="oauth-status" role="status">
          El acceso estará disponible al terminar la configuración de Google.
        </p>
      )}
    </div>
  );
}
