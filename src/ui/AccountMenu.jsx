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
    <div className="account">
      <span className="row">
        <label className="row">
          <input type="checkbox" checked={tenant.settings.strictRules} onChange={toggleStrictRules} />
          Griežtas režimas
        </label>
        <button className="help" type="button" popoverTarget="strict-help" aria-label="Kas yra griežtas režimas?">?</button>
      </span>
      <div id="strict-help" className="panel help-popover" popover="auto">
        <strong>Griežtas režimas</strong>
        <p>Kai įjungtas, planas, kurį sudarei ar pakeitei pats, neišsaugomas, jei pažeidžia bent vieną taisyklę: įranga, skausmai, dienos, trukmė, poilsis ar lygis. Kai išjungtas, toks planas išsaugomas su įspėjimu.</p>
        <p className="muted small">AI sudarytas planas su pažeidimais neišsaugomas niekada. Nustatymas galioja visiems kliento {tenant.name} naudotojams, keisti jį gali tik administratorius.</p>
      </div>
      <span className="avatar" aria-hidden="true">{user.name[0]}</span>
      <span className="account-name">
        {user.name}
        <span className="muted small">{ROLE_LABELS[user.role]}, klientas {tenant.name}</span>
      </span>
      <button className="button button-quiet" onClick={logOut}>Atsijungti</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
