import { AppHeader } from "@/ui/AppHeader";
import { LoginForm } from "@/ui/LoginForm";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <main className="page">
      <AppHeader />
      <LoginForm />
    </main>
  );
}
