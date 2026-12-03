import Link from "next/link";
import { ProfileSummary } from "./ProfileSummary";

export function ProfileCard({ tenant, profile, canEdit }) {
  return (
    <section className="panel stack">
      <div className="day-header">
        <h2>Profilis</h2>
        {canEdit && <Link className="button button-quiet" href="/onboarding">Keisti profilį</Link>}
      </div>
      <p className="muted">{tenant.description}</p>
      <ProfileSummary profile={profile} />
    </section>
  );
}
