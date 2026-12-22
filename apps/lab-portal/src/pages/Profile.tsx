import { Link } from "react-router-dom";
import { AppShell } from "@/components/app-shell";
import { PageHeader } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";
import { useManagement } from "@/lib/management";
import { wat } from "@/lib/lab-workflow";
export default function Profile() {
  const { owner, currentLab, branches } = useAuth();
  const { data } = useManagement();
  return (
    <AppShell>
      <PageHeader title="Laboratory profile" subtitle={currentLab?.name} />
      <div className="grid gap-6 md:grid-cols-2">
        <article className="lab-box">
          <h2>Approved details</h2>
          <p>{currentLab?.phone}</p>
          {owner && data && (
            <>
              <code>{data.profile.registration_number}</code>
              <p>{data.profile.email}</p>
              <p>{data.profile.about}</p>
              <p>Verification expires {wat(data.profile.expires_at)}</p>
              <p>Approved information remains visible during review.</p>
              <Link className="text-primary underline" to="/register">
                Update details, photos or renew
              </Link>
            </>
          )}
        </article>
        <article className="lab-box">
          <h2>Branches</h2>
          {branches.map((b) => (
            <div key={b.id}>
              <strong>{b.name}</strong>
              <p>{b.address}</p>
            </div>
          ))}
        </article>
        {owner && (
          <article className="lab-box">
            <h2>Welcome pack</h2>
            <ol className="space-y-2 list-decimal pl-5">
              <li>
                <Link to="/settings">Confirm hours and add staff</Link>
              </li>
              <li>
                <Link to="/tests">Publish prices for each collection method</Link>
              </li>
              <li>
                <Link to="/growth">Print your booking poster</Link>
              </li>
            </ol>
          </article>
        )}
      </div>
    </AppShell>
  );
}
