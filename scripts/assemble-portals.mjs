import { cp } from "node:fs/promises";

// Keep deployment output separate from the individual Vite and Turbo caches.
for (const [name, app] of Object.entries({
  patient: "patient-portal",
  provider: "provider-portal",
  lab: "lab-portal",
  "imaging-center": "imaging-center-portal",
  admin: "super-admin-portal",
})) {
  await cp(`apps/${app}/dist`, `dist/_portals/${name}`, { recursive: true });
}
await cp("apps/hmo/index.html", "dist/_portals/hmo/index.html");
await cp("dist/_portals/patient/index.html", "dist/index.html");
