import { redirect } from "next/navigation";
import { can } from "@/server/access";
import { currentUser } from "@/server/tenantContext";
import { AppHeader } from "@/ui/AppHeader";
import { OnboardingChat } from "@/ui/OnboardingChat";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  if (!can(user, "changePlan")) redirect("/");

  return (
    <main className="page">
      <AppHeader />
      <OnboardingChat />
    </main>
  );
}
