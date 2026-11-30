// Quality attribute: reliability (design document, section 4).
// Scenario: 30 broken AI answers, each with at least one R1–R6 or format error, and 50 test profiles.
// Success: every broken answer is caught with the right rule, and no plan with an error reaches the user.
import { describe, expect, it } from "vitest";
import { EXERCISE_CATALOG } from "@/core/exerciseCatalog";
import { eligibleExercises } from "@/core/exercises";
import { buildFallbackPlan } from "@/core/fallbackPlan";
import { checkPlan } from "@/core/planRules";
import { PlanGenerator } from "@/core/PlanGenerator";
import { EQUIPMENT, ProfileSchema, WEEKDAYS } from "@/core/profile";
import { ScriptedAiClient } from "./support";

const profile = {
  level: 1,
  trainingDays: ["monday", "tuesday", "thursday"],
  sessionMinutes: 45,
  equipment: ["dumbbells", "bench"],
  pains: ["knee"],
};

// A valid plan for the profile; every broken answer is one change of it.
const validPlan = buildFallbackPlan(profile, eligibleExercises(profile));

function idsWhere(predicate, count) {
  return EXERCISE_CATALOG.filter(predicate).slice(0, count).map((exercise) => exercise.id);
}
const fitsExceptFor = (check) => (exercise) => check(exercise) && exercise.complexity <= 1 && !exercise.unsuitableFor.includes("knee");
const needsMissingEquipment = idsWhere(fitsExceptFor((e) => e.equipment.some((item) => !profile.equipment.includes(item))), 4);
const hurtsKnee = idsWhere((e) => e.unsuitableFor.includes("knee") && e.complexity <= 1 && e.equipment.every((item) => profile.equipment.includes(item)), 4);
const tooComplex = idsWhere((e) => e.complexity > 1 && !e.unsuitableFor.includes("knee") && e.equipment.every((item) => profile.equipment.includes(item)), 2);

function changed(change) {
  const plan = structuredClone(validPlan);
  change(plan);
  return plan;
}
const addTo = (dayIndex, exerciseId, sets = 1) => (plan) => plan.days[dayIndex].exercises.push({ exerciseId, sets, reps: 10 });

const BROKEN_ANSWERS = [
  ["FORMAT", "answer is null", null],
  ["FORMAT", "answer is text", "Here is your plan!"],
  ["FORMAT", "days is not a list", { days: "monday" }],
  ["FORMAT", "sets is a string", changed((plan) => (plan.days[0].exercises[0].sets = "3"))],
  ["FORMAT", "reps is 0", changed((plan) => (plan.days[1].exercises[0].reps = 0))],
  ["CATALOG", "made-up exercise", changed(addTo(0, "mega-squat-3000"))],
  ["CATALOG", "exercise name instead of id", changed((plan) => (plan.days[2].exercises[0].exerciseId = "Push-up"))],
  ...needsMissingEquipment.map((id, index) => ["R1", `needs equipment: ${id}`, changed(addTo(index % 3, id))]),
  ...hurtsKnee.map((id, index) => ["R2", `hurts the knee: ${id}`, changed(addTo(index % 3, id))]),
  ["R3", "same day twice", changed((plan) => (plan.days[1].day = plan.days[0].day))],
  ["R3", "extra day", changed((plan) => plan.days.push({ day: "saturday", exercises: plan.days[0].exercises }))],
  ["R3", "missing day", changed((plan) => plan.days.pop())],
  ["R3", "day not chosen by the user", changed((plan) => (plan.days[2].day = "sunday"))],
  ["R4", "too many exercises on Monday", changed((plan) => plan.days[0].exercises.push(...plan.days[1].exercises, ...plan.days[2].exercises))],
  ["R4", "too many sets on Tuesday", changed((plan) => plan.days[1].exercises.push(...plan.days[1].exercises.map((e) => ({ ...e })), ...plan.days[2].exercises))],
  ["R4", "long day on Thursday", changed((plan) => plan.days[2].exercises.push(...plan.days[0].exercises, ...plan.days[1].exercises))],
  ["R5", "Tuesday repeats Monday", changed((plan) => (plan.days[1].exercises = structuredClone(plan.days[0].exercises)))],
  ["R5", "Monday repeats Tuesday", changed((plan) => (plan.days[0].exercises = structuredClone(plan.days[1].exercises)))],
  ["R5", "same exercise Monday and Tuesday", changed((plan) => plan.days[1].exercises.push({ ...plan.days[0].exercises[0] }))],
  ["R5", "same exercise Tuesday and Monday", changed((plan) => plan.days[0].exercises.push({ ...plan.days[1].exercises[0] }))],
  ...tooComplex.map((id, index) => ["R6", `too complex: ${id}`, changed(addTo(index, id))]),
  ["R6", "4 sets for a beginner", changed((plan) => (plan.days[0].exercises[0].sets = 4))],
  ["R6", "5 sets for a beginner", changed((plan) => (plan.days[2].exercises[0].sets = 5))],
];

// 50 profiles: every level, 2–6 days, 20–120 minutes, different equipment and pains.
const TEST_PROFILES = Array.from({ length: 50 }, (_, index) => {
  const dayCount = 2 + (index % 5);
  return {
    level: 1 + (index % 3),
    trainingDays: WEEKDAYS.filter((_, dayIndex) => dayIndex % Math.ceil(7 / dayCount) === 0 || dayIndex < dayCount)
      .slice(0, dayCount),
    sessionMinutes: [20, 30, 45, 60, 90, 120][index % 6],
    equipment: EQUIPMENT.filter((_, itemIndex) => (index >> itemIndex) % 2 === 1 || index % 7 === 0),
    pains: [[], ["knee"], ["back"], ["shoulder"], ["knee", "back"], ["knee", "back", "shoulder"]][index % 6],
  };
});

describe("Reliability: broken AI answers", () => {
  it("has 30 broken answers and a valid base plan", () => {
    expect(BROKEN_ANSWERS).toHaveLength(30);
    expect(checkPlan(validPlan, profile).violations).toEqual([]);
  });

  it.each(BROKEN_ANSWERS)("%s is found: %s", async (rule, _name, answer) => {
    expect(checkPlan(answer, profile).violations.map((violation) => violation.rule)).toContain(rule);

    // The AI gives the same broken answer twice; the user must not get it.
    const result = await new PlanGenerator(new ScriptedAiClient([answer, answer])).generate(profile);
    expect(result.status).toBe("simplified");
    expect(checkPlan(result.plan, profile).violations).toEqual([]);
  });
});

describe("Reliability: 50 test profiles", () => {
  it("never gives a plan with an error, even when the AI fails twice", async () => {
    const outcome = { simplified: 0, error: 0 };
    for (const testProfile of TEST_PROFILES) {
      expect(ProfileSchema.safeParse(testProfile).success).toBe(true);
      const ai = new ScriptedAiClient([{ days: "broken" }, new Error("timeout")]);
      const result = await new PlanGenerator(ai).generate(testProfile);

      expect(result.status).not.toBe("ready");
      if (result.plan) expect(checkPlan(result.plan, testProfile).violations).toEqual([]);
      outcome[result.status]++;
    }
    console.log(`50 profiles: ${outcome.simplified} valid simplified plans, ${outcome.error} clear errors, 0 plans with errors`);
  });
});
