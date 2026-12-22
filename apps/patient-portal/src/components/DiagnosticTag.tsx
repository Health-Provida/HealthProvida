export function imagingCenter(clinic: { practice_type?: string; practitioner_category?: string }) {
  return /^(diagnostic cent(er|re)|imaging cent(er|re))$/i.test(
    clinic.practice_type || clinic.practitioner_category || "",
  );
}
export default function DiagnosticTag({
  clinic,
}: {
  clinic: { practice_type?: string; practitioner_category?: string };
}) {
  if (imagingCenter(clinic))
    return (
      <span className="rounded-md bg-emerald-100 px-2 py-1 text-sm text-emerald-900">
        Imaging Center
      </span>
    );
  if (/laboratory/i.test(clinic.practice_type ?? ""))
    return (
      <span className="rounded-md bg-green-50 px-2 py-1 text-sm text-green-800">Laboratory</span>
    );
  return <>{clinic.practice_type}</>;
}
