import { describe, expect, it } from "vitest";
import { OnboardingService } from "@/services/OnboardingService";
import { openDatabase } from "@/storage/database";
import { TenantStore } from "@/storage/TenantStore";

describe("OnboardingService.confirm", () => {
  it("keeps a plan that still fits and drops one that no longer fits the new profile", () => {
    const store = new TenantStore(openDatabase(":memory:"), "rita");
    const onboarding = new OnboardingService(store, null);
    const profile = store.findProfile();

    onboarding.confirm(profile);
    expect(store.findPlan()).not.toBeNull();

    onboarding.confirm({ ...profile, trainingDays: ["monday", "tuesday", "thursday", "saturday"] });
    expect(store.findPlan()).toBeNull();
  });
});
