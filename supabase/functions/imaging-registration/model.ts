export const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const catalog: Record<string, string[]> = {
  MRI: ["MRI Brain", "MRI Lumbar Spine", "MRI Cervical Spine", "MRI Knee"],
  CT: ["CT Chest", "CT Brain", "CT Abdomen"],
  "Digital X-ray": ["Chest X-ray", "Spine X-ray"],
  Ultrasound: ["Abdominal Ultrasound", "Pelvic Ultrasound", "Obstetric Ultrasound"],
  Mammography: ["Mammography"],
  "Doppler Ultrasound": ["Doppler Ultrasound"],
  Fluoroscopy: ["Fluoroscopy"],
  "Bone Density Scan": ["DEXA"],
  Other: [],
};
export function branch() {
  return {
    name: "",
    phone: "",
    email: "",
    street: "",
    city: "",
    state: "",
    lga: "",
    landmark: "",
    latitude: "",
    longitude: "",
    hours: days.map((day, i) => ({
      day,
      isOpen: i < 5,
      openTime: "08:00",
      closeTime: "18:00",
    })),
  };
}
export type Branch = ReturnType<typeof branch>;
export type Service = {
  category: string;
  name: string;
  price: string;
  duration: string;
};
export function initial(email: string) {
  return {
    name: "",
    number: "",
    type: "",
    otherType: "",
    website: "",
    contact: "",
    role: "",
    email,
    phone: "",
    branches: [branch()],
    modalities: [] as string[],
    services: [] as Service[],
    scheduled: true,
    walkIn: false,
    turnaround: "Within 24 hours",
    contrast: "",
    preparation: "",
    registration: "",
    identity: "",
    professional: "",
    photo: "",
    versions: { terms: "", fees: "", data: "" },
    authorized: false,
    consent: false,
  };
}
export type Evidence = "registration" | "identity" | "professional" | "photo";
export type Requirements = {
  required: Evidence[];
  versions: { terms: string; fees: string; data: string };
};
export const evidence: Record<Evidence, string> = {
  registration: "Facility registration",
  identity: "Authorized representative identity",
  professional: "Professional licence",
  photo: "Imaging center photo",
};
export const agreements = {
  terms: "Provider terms",
  fees: "Fee agreement",
  data: "Data processing agreement",
};
export type Application = ReturnType<typeof initial>;
const valid = (s: string) => typeof s === "string" && !!s.trim() && s.length <= 250;
const phone = (s: string) => valid(s) && /^\+?\d{9,15}$/.test(s.replace(/[\s()-]/g, ""));
const email = (s: string) => valid(s) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
export function validate(a: Application, step: number, rules?: Requirements): string {
  if (step === 0) {
    if (![a.name, a.number, a.contact].every(valid) || (a.type === "Other" && !valid(a.otherType)))
      return "Complete the organization and contact names, registration number and center type if applicable.";
    if (!phone(a.phone) || !email(a.email)) return "Enter a valid contact email and phone number.";
    if (a.website && !/^https?:\/\/[^ ]+\.[^ ]+$/i.test(a.website))
      return "Enter a website starting with https://.";
  }
  if (step === 1) {
    if (!Array.isArray(a.branches) || !a.branches.length || a.branches.length > 20)
      return "Add between 1 and 20 branches.";
    const seen = new Set<string>();
    for (const [i, b] of a.branches.entries()) {
      const label = "Branch " + (i + 1);
      if (
        ![b.name, b.street, b.city, b.state].every(valid) ||
        !phone(b.phone) ||
        (b.email && !email(b.email))
      )
        return label + " needs a name, valid contact details and address.";
      const key = b.name.trim().toLowerCase();
      if (seen.has(key)) return "Give each branch a distinct name.";
      seen.add(key);
      if (
        (b.latitude || b.longitude) &&
        (!b.latitude.trim() ||
          !b.longitude.trim() ||
          !(Math.abs(+b.latitude) <= 90 && Math.abs(+b.longitude) <= 180))
      )
        return label + " needs both valid map coordinates or neither.";
      if (
        b.hours.length !== 7 ||
        !b.hours.some((h) => h.isOpen) ||
        b.hours.some(
          (h, j) =>
            h.day !== days[j] ||
            typeof h.isOpen !== "boolean" ||
            (h.isOpen &&
              (!clock.test(h.openTime) || !clock.test(h.closeTime) || h.openTime >= h.closeTime)),
        )
      )
        return (
          label +
          " needs valid opening hours for at least one day. Closing time must follow opening time."
        );
    }
  }
  if (step === 2) {
    if (
      !a.modalities.length ||
      !a.services.length ||
      a.services.length > 150 ||
      a.modalities.some(
        (m) => !Object.hasOwn(catalog, m) || !a.services.some((s) => s.category === m),
      )
    )
      return "Add at least one service for each selected modality.";
    const seen = new Set<string>();
    for (const s of a.services) {
      if (
        !valid(s.name) ||
        !a.modalities.includes(s.category) ||
        !/^\d{1,10}(\.\d{1,2})?$/.test(s.price) ||
        +s.price <= 0 ||
        !Number.isInteger(+s.duration) ||
        +s.duration < 1 ||
        +s.duration > 720
      )
        return "Each service needs a name, positive price and duration of 1–720 minutes.";
      const key = s.name.trim().toLowerCase();
      if (seen.has(key)) return "Use a different name for each service.";
      seen.add(key);
    }
    if (!valid(a.turnaround) || (!a.scheduled && !a.walkIn))
      return "Choose how patients can visit and a report turnaround time.";
  }
  if (step === 3 && rules) {
    for (const key of rules.required) if (!a[key]) return "Upload " + evidence[key] + ".";
    for (const k of Object.keys(agreements) as (keyof typeof agreements)[])
      if (!rules.versions[k] || a.versions?.[k] !== rules.versions[k])
        return "Review and sign the current " + agreements[k] + ".";
  }
  if (step === 3 && (a.authorized !== true || a.consent !== true))
    return "Accept both declarations before submitting.";
  return "";
}
export function applicationRows(a: Application, user: string, group: string) {
  const { branches, registration, ...details } = a;
  return branches.map((b) => ({
    applicant_id: user,
    practitioner_name:
      a.name.trim() === b.name.trim() ? a.name.trim() : a.name.trim() + " — " + b.name.trim(),
    practitioner_type: "Diagnostic Center",
    registration_number: a.number.trim(),
    registration_document: registration || null,
    email: b.email || a.email,
    phone: b.phone,
    address: [b.street, b.landmark, b.lga, b.city, b.state].filter(Boolean).join(", "),
    city: b.city,
    state: b.state,
    latitude: b.latitude ? +b.latitude : null,
    longitude: b.longitude ? +b.longitude : null,
    specialties: a.modalities,
    equipment: a.modalities,
    // The existing approval RPC imports only entries with isOpen. Keep the private
    // application extension separate from public tags, photos and clinic details.
    operating_hours: [...b.hours, { imaging: { ...details, group, branch: b.name, version: 1 } }],
  }));
}
