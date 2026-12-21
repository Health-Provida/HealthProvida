import { supabase } from "./supabase";

export const departments = [
  "Haematology",
  "Chemical Pathology",
  "Microbiology",
  "Histopathology",
  "Radiology & Imaging",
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

export async function submitApplication(form: Application, userId: string) {
  if (!supabase) throw new Error("Registration is unavailable.");
  const registration_number = form.registration_number.trim();
  // A retry after losing the insert response should recover the existing receipt.
  const { data, error } = await supabase
    .from("lab_applications")
    .select("id,email")
    .eq("applicant_id", userId)
    .eq("registration_number", registration_number)
    .eq("status", "pending")
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (data) return { existing: true, email: data.email as string };
  const { error: insertError } = await supabase
    .from("lab_applications")
    .insert({ ...form, registration_number, applicant_id: userId, status: "pending" });
  if (insertError) throw insertError;
  return { existing: false, email: form.email };
}
