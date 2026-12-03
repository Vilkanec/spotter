"use client";

import { useRouter } from "next/navigation";
import { exerciseName } from "@/core/exercises";
import { WEEKDAY_LABELS } from "@/core/labels";
import { dayDurationMinutes } from "@/core/plan";
import { isDayDone, isExerciseDone } from "@/core/progress";
import { sendJson } from "./api";
import { ExerciseImage } from "./ExerciseImage";

export function PlanView({ overview }) {
  const router = useRouter();
  const { plan, completions, source, warnings } = overview;

  async function setDone(day, exerciseId, done) {
    await sendJson("/api/plan/completions", "PUT", { day: day.day, exerciseId, done });
    router.refresh();
  }

  return (
    <>
      {source === "simplified" && (
        <p className="notice">AI planas du kartus nepraėjo patikros, todėl Spotter sudarė paprastesnį viso kūno planą.</p>
      )}
      {warnings.length > 0 && (
        <div className="notice notice-warning" role="status">
          Planas išsaugotas su įspėjimais:
          <ul>
            {warnings.map((warning, index) => (
              <li key={index}>{warning.message}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="days">
        {plan.days.map((day) => {
          const dayDone = isDayDone(completions, day);
          return (
            <section key={day.day} className="day" data-done={dayDone}>
              <div className="day-header">
                <div>
                  <h2>{WEEKDAY_LABELS[day.day]}</h2>
                  <p className="muted small">{dayDurationMinutes(day)} min. su apšilimu</p>
                </div>
                <button className="button" type="button" onClick={() => setDone(day, null, !dayDone)}>
                  {dayDone ? "Atšaukti" : "Pažymėti dieną"}
                </button>
              </div>
              {day.exercises.map((planned) => {
                const done = isExerciseDone(completions, day.day, planned.exerciseId);
                return (
                  <label key={planned.exerciseId} className="exercise" data-done={done}>
                    <input type="checkbox" checked={done} onChange={() => setDone(day, planned.exerciseId, !done)} />
                    <ExerciseImage exerciseId={planned.exerciseId} name={exerciseName(planned.exerciseId)} size={48} />
                    <span className="exercise-name">{exerciseName(planned.exerciseId)}</span>
                    <span className="volume">
                      {planned.sets} × {planned.reps}
                    </span>
                  </label>
                );
              })}
            </section>
          );
        })}
      </div>
    </>
  );
}
