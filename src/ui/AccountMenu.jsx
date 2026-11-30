"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { errorMessage, sendJson } from "./api";

const ROLE_LABELS = { admin: "administratorius", member: "narys" };

export function AccountMenu({ user, tenant }) {
  const router = useRouter();
  const [error, setError] = useState(null);

  async function toggleStrictRules(event) {
    setError(null);
    try {
      await sendJson(`/api/tenants/${tenant.id}/settings`, "PUT", { strictRules: event.target.checked });
      router.refresh();
    } catch (failure) {
      setError(errorMessage(failure));
    }
  }

  async function logOut() {
    await sendJson("/api/session", "DELETE");
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="stack small" style={{ alignItems: "flex-end", gap: 4 }}>
      <div className="row">
        <span>{user.name} · {tenant.name} · {ROLE_LABELS[user.role]}</span>
        <button className="button button-quiet" onClick={logOut}>Atsijungti</button>
      </div>
      <label className="row">
        <input type="checkbox" checked={tenant.settings.strictRules} onChange={toggleStrictRules} />
        Griežtas režimas
      </label>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
