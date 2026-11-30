import { describe, expect, it } from "vitest";
import { openDatabase } from "@/storage/database";
import { TenantStore } from "@/storage/TenantStore";
import { exercises, plan, planServiceFor } from "./support";

const today = new Date(2026, 10, 9);

describe("Client setting: strict mode", () => {
  it("changes how only that client's manual plans are saved", () => {
    const database = openDatabase(":memory:");
    new TenantStore(database, "alex").saveSettings({ strictRules: true });
    const alex = planServiceFor(database, "alex");
    const rita = planServiceFor(database, "rita");

    // Same action for both: a plan with an exercise that needs missing equipment (R1).
    const alexPlan = plan({ monday: exercises(["lat-pulldown"]), wednesday: exercises(["hammer-curl"]), friday: exercises(["lateral-raise"]) });
    const ritaPlan = plan({ tuesday: exercises(["lat-pulldown"]), thursday: exercises(["hammer-curl"]), saturday: exercises(["dead-bug"]) });

    expect(() => alex.saveManual(alexPlan)).toThrow("Įjungtas griežtas režimas");
    expect(alex.overview(today)).toBeNull();

    expect(rita.saveManual(ritaPlan).map((warning) => warning.rule)).toEqual(["R1"]);
    expect(rita.overview(today).plan).toEqual(ritaPlan);
  });
});
