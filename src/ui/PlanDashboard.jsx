"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sortWeekdays } from "@/core/profile";
import { errorMessage, sendJson } from "./api";
import { PlanEditor } from "./PlanEditor";
import { PlanView } from "./PlanView";

export function PlanDashboard({ profile, overview, canEdit }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const result = await sendJson("/api/plan/generate", "POST");
      if (result.status === "error") setError(result.message);
      router.refresh();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  async function save(plan) {
    await sendJson("/api/plan", "PUT", plan);
    setEditing(false);
    router.refresh();
  }

  if (editing) {
    const emptyPlan = { days: sortWeekdays(profile.trainingDays).map((day) => ({ day, exercises: [] })) };
    return <PlanEditor initialPlan={overview?.plan ?? emptyPlan} onSave={save} onCancel={() => setEditing(false)} />;
  }

  return (
    <div className="stack">
      <div className="page-title">
        <div>
          <h1>Savaitės planas</h1>
          <p className="muted">
            {overview ? `Atlikta ${overview.completedDays} iš ${overview.plan.days.length} treniruočių šią savaitę` : "Plano dar nėra"}
          </p>
          {overview && <progress value={overview.completedDays} max={overview.plan.days.length} aria-label="Savaitės progresas" />}
        </div>
        {canEdit && <div className="row">
          <button className="button" type="button" onClick={() => setEditing(true)} disabled={busy}>
            {overview ? "Redaguoti planą" : "Susidaryti pačiam"}
          </button>
          <button className="button button-primary" type="button" onClick={generate} disabled={busy}>
            {overview ? "Generuoti naują planą" : "Generuoti planą"}
          </button>
        </div>}
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {busy && <p className="notice" role="status">Generuojamas ir tikrinamas planas. Tai gali užtrukti iki minutės.</p>}

      {overview ? (
        <PlanView overview={overview} />
      ) : (
        <p className="panel empty">
          {canEdit
            ? "Sugeneruok planą su AI arba susidaryk jį pats. Kiekvienas planas tikrinamas pagal tavo profilį: laiką, įrangą, lygį ir skausmus."
            : "Plano dar nėra. Jį sudaro kliento administratorius, o tu galėsi žymėti atliktus pratimus."}
        </p>
      )}

      <p className="muted small">Spotter nėra gydytojo patarimas. Pratimai atrenkami pagal tavo nurodytus skausmus.</p>
    </div>
  );
}
