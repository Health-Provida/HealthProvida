import { rpc } from "./lab-workflow";

export const departments = [
  "Haematology",
  "Chemical Pathology",
  "Microbiology",
  "Histopathology",
  "Molecular Diagnostics",
];
export const tests = [
  "Full Blood Count (FBC)",
  "Malaria Parasite (MP)",
  "Lipid Profile",
  "HbA1c",
  "Liver Function Test (LFT)",
  "Urinalysis",
];
export function branch(name = "") {
  return {
    name,
    address: "",
    phone: "",
    city: "",
    state: "",
    operating_hours: [
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ].map((day, i) => ({
      day,
      isOpen: i < 6,
      openTime: i < 5 ? "07:30" : "08:00",
      closeTime: i < 5 ? "18:00" : "14:00",
    })),
  };
}
export function application(email: string) {
  return {
    evidence: {} as Record<string, string>,
    agreements: {} as Record<string, string>,
    lab_name: "",
    registration_number: "",
    lab_type: "",
    website: "",
    contact_person_name: "",
    email,
    phone: "",
    branches: [branch("Main branch")],
    test_catalog: {
      selected_categories: [] as string[],
      selected_tests: [] as string[],
      custom_tests: [] as { name: string; category: string; price: string }[],
    },
    home_collection: false,
    turnaround_time_hours: 24,
  };
}
export type Application = ReturnType<typeof application>;

export type Registration = {
  draft?: { form: Partial<Application>; step: number };
  application?: Application & { stage: string; reason?: string };
  config: { checklist: string[]; agreements: Record<string, string> };
};
export const loadApplication = () => rpc<Registration>("lab_application", { action: "load" });
export const saveApplication = (form: Application, step: number) =>
  rpc("lab_application", { action: "save", payload: { form, step } });
export const submitApplication = (form: Application) =>
  rpc<{ existing: boolean; email: string }>("lab_application", {
    action: "submit",
    payload: { form },
  });
