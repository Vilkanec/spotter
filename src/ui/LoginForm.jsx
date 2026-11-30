"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { errorMessage, sendJson } from "./api";

export function LoginForm() {
  const router = useRouter();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await sendJson("/api/session", "POST", { login, password });
      router.push("/");
      router.refresh();
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  }

  return (
    <form className="panel stack" onSubmit={submit}>
      <h1>Prisijungimas</h1>
      <label className="field" htmlFor="login">Prisijungimo vardas</label>
      <input id="login" className="input" autoComplete="username" value={login} onChange={(event) => setLogin(event.target.value)} />
      <label className="field" htmlFor="password">Slaptažodis</label>
      <input id="password" className="input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button button-primary" disabled={busy || !login || !password}>Prisijungti</button>
    </form>
  );
}
