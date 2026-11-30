import { redirect } from "next/navigation";
import { currentUser } from "@/server/tenantContext";
import { AppHeader } from "@/ui/AppHeader";
import { OnboardingChat } from "@/ui/OnboardingChat";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  if (!(await currentUser())) redirect("/login");

  return (
    <main className="page">
      <AppHeader />
      <OnboardingChat />
    </main>
  );
}
