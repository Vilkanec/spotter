import { redirect } from "next/navigation";
import { can } from "@/server/access";
import { currentServices, currentTenant, currentUser } from "@/server/tenantContext";
import { AppHeader } from "@/ui/AppHeader";
import { PlanDashboard } from "@/ui/PlanDashboard";
import { ProfileCard } from "@/ui/ProfileCard";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const canEdit = can(user, "changePlan");
  const { onboarding, plans } = await currentServices();
  const profile = onboarding.findProfile();
  if (!profile && canEdit) redirect("/onboarding");

  return (
    <main className="page">
      <AppHeader />
      {profile ? (
        <div className="dashboard">
          <PlanDashboard profile={profile} overview={plans.overview(new Date())} canEdit={canEdit} />
          <ProfileCard tenant={await currentTenant()} profile={profile} canEdit={canEdit} />
        </div>
      ) : (
        <p className="panel">Profilio dar nėra. Jį užpildo kliento administratorius.</p>
      )}
    </main>
  );
}
