"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { errorMessage, sendJson } from "./api";

export function LoginForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    // Read the inputs at submit time: browser autofill does not always fire onChange.
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await sendJson("/api/session", "POST", { login: form.get("login"), password: form.get("password") });
      router.push("/");
      router.refresh();
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  }

  return (
    <form className="panel stack" onSubmit={submit}>
      <h2>Prisijunk</h2>
      <label className="field" htmlFor="login">Prisijungimo vardas</label>
      <input id="login" name="login" className="input" autoComplete="username" required />
      <label className="field" htmlFor="password">Slaptažodis</label>
      <input id="password" name="password" className="input" type="password" autoComplete="current-password" required />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button button-primary" disabled={busy}>Prisijungti</button>
      <p className="muted small">Demo paskyra: admin / admin</p>
    </form>
  );
}
