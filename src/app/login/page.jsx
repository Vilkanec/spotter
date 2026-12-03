import { AppHeader } from "@/ui/AppHeader";
import { LoginForm } from "@/ui/LoginForm";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return (
    <main className="page auth-page">
      <AppHeader />
      <div className="auth-layout">
        <section className="auth-hero">
          <h1>Treniruotės pagal tavo savaitę</h1>
          <p>Spotter sudaro savaitės planą pagal tavo laiką, įrangą ir tai, kas skauda, ir patikrina kiekvieną pratimą.</p>
        </section>
        <LoginForm />
      </div>
    </main>
  );
}
