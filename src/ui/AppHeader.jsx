import Link from "next/link";
import { currentTenant, currentUser } from "@/server/tenantContext";
import { AccountMenu } from "./AccountMenu";

export async function AppHeader() {
  const user = await currentUser();

  return (
    <header className="header">
      <Link className="wordmark" href="/">
        <img src="/icon.svg" alt="" width={28} height={28} />
        Spotter
      </Link>
      {user && <AccountMenu user={user} tenant={await currentTenant()} />}
    </header>
  );
}
