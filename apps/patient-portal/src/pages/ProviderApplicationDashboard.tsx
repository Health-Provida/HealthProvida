import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { supabase } from '@/utils/supabase';
import { documentTypes, photoTypes, uploadApplicationFile } from '@/utils/applicationFiles';
import JoinProviderPage from './JoinProviderPage';

type Correction = { id: string; reason: string };
type Application = {
  id: string; practitioner_name: string; practitioner_type: string; address: string;
  created_at: string; status: string; registration_number: string | null;
  registration_document: string | null; facility_image_urls: string[]; facility_image_url: string | null;
  requested_changes: Record<string, Correction>;
};

function ReplaceFile({ appId, owner, slot, correction, refresh }: {
  appId: string; owner: string; slot: string; correction: Correction; refresh: () => Promise<unknown>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const registration = slot === 'registration';
  async function replace() {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    try {
      const path = await uploadApplicationFile(file, owner, registration);
      const result = await supabase.rpc('replace_application_file', {
        app_id: appId, slot, request_id: correction.id, object_name: path,
      });
      if (result.error) throw new Error(result.error.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Replacement failed. Please try again.');
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  return <div className="mt-3 space-y-2">
    <p className="text-amber-900">{correction.reason}</p>
    <label className="block text-sm">Choose {registration ? 'a PDF, JPEG or PNG' : 'a JPEG, PNG or WebP'} up to 5 MB
      <input type="file" className="block mt-2 max-w-full" accept={registration ? documentTypes : photoTypes}
        disabled={busy} onChange={e => setFile(e.target.files?.[0] ?? null)} />
    </label>
    <button className="rounded-lg bg-blue-700 text-white px-4 py-2 disabled:opacity-50" disabled={!file || busy} onClick={replace}>
      {busy ? 'Submitting…' : 'Submit replacement'}
    </button>
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </div>;
}

export default function ProviderApplicationDashboard() {
  const { user } = useAuth();
  const [applying, setApplying] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const applications = useQuery({
    queryKey: ['my-provider-applications', user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Application[]> => {
      const { data, error } = await supabase.from('provider_applications')
        .select('id, practitioner_name, practitioner_type, address, created_at, status, registration_number, registration_document, facility_image_urls, facility_image_url, requested_changes')
        .eq('applicant_id', user!.id).order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  const refresh = () => applications.refetch();
  if (!applications.data || (submitted && applications.isFetching)) {
    return <main className="mx-auto max-w-xl p-8">{applications.isError
      ? <><p role="alert">Your application status could not be loaded.</p><button onClick={refresh}>Try again</button></>
      : <p role="status">Loading your application…</p>}</main>;
  }
  const canApply = applications.data.every(a => a.status === 'rejected');
  if (!submitted && canApply && (!applications.data.length || applying)) {
    return <JoinProviderPage onSubmitted={() => { setSubmitted(true); setApplying(false); void refresh(); }} />;
  }
  return <main className="min-h-screen bg-slate-50 text-slate-900 px-4 py-10">
    <div className="mx-auto max-w-3xl space-y-6">
      <Link to="/" className="text-blue-700">← Home</Link>
      <h1 className="text-3xl font-bold">Your provider application</h1>
      <button className="text-blue-700 underline" onClick={refresh}>Refresh status</button>
      {applications.isError && <p role="alert">Status could not be refreshed. Please try again.</p>}
      {applications.data.map(a => {
        const pending = a.status === 'pending';
        const changes = pending && Object.keys(a.requested_changes).length > 0;
        const photos = a.facility_image_urls?.length ? a.facility_image_urls : a.facility_image_url ? [a.facility_image_url] : [];
        const files = photos.map((url, i) => ({ slot: 'photo-' + (i + 1), label: 'Facility photo ' + (i + 1), url }));
        if (a.registration_document || a.requested_changes.registration) files.unshift({ slot: 'registration', label: 'Registration document', url: '' });
        return <article key={a.id} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <header><h2 className="text-xl font-semibold">{a.practitioner_name}</h2>
            <p>{a.practitioner_type} · {a.address}</p>
            <p className="text-sm text-slate-600">Submitted {new Date(a.created_at).toLocaleDateString()}</p>
            {a.registration_number && <p className="text-sm">Registration number · {a.registration_number}</p>}
          </header>
          <section className={changes ? 'rounded-lg bg-amber-50 p-4' : 'rounded-lg bg-blue-50 p-4'}>
            <h3 className="font-semibold">{pending ? changes ? 'Changes needed' : 'Profile under review' : a.status === 'approved' ? 'Profile approved' : 'Application declined'}</h3>
            <p>{pending ? changes ? 'Update the files marked below. Your other details are saved.' : 'Your profile is private while our team reviews it. We will email you when a file needs attention or a decision is ready.' : a.status === 'approved' ? 'Your provider workspace is ready.' : 'Contact support if you have questions about this decision.'}</p>
            {a.status === 'approved' && <Link className="text-blue-700 underline" to="/provider/dashboard">Open provider workspace</Link>}
          </section>
          <ul className="divide-y">{files.map(({ slot, label, url }) => <li key={slot} className="py-3">
            <div className="flex justify-between gap-3"><strong>{label}</strong><span>{pending && a.requested_changes[slot] ? 'Action required' : 'Received'}</span></div>
            {/^https?:\/\//.test(url) && <a className="text-sm text-blue-700 underline" href={url} target="_blank" rel="noreferrer">View {label.toLowerCase()}</a>}
            {pending && a.requested_changes[slot] && <ReplaceFile key={a.requested_changes[slot].id} appId={a.id} owner={user!.id} slot={slot} correction={a.requested_changes[slot]} refresh={refresh} />}
          </li>)}</ul>
        </article>;
      })}
      {applications.data.length > 0 && canApply && <button onClick={() => { setSubmitted(false); setApplying(true); }}>Start a new application</button>}
    </div>
  </main>;
}
