export type VerificationStatus = "pending" | "submitted" | "under_review" | "verified" | "rejected" | "changes_required";
export type ClinicStatus = "active" | "suspended" | "pending" | "inactive";
export type ClinicVisibility = "public" | "hidden" | "promoted";

export interface Clinic {
  id: number;
  name: string;
  slug: string;
  facility_type: string;
  description: string | null;
  address: string;
  city: string;
  state: string;
  region: string | null;
  phone: string;
  email: string;
  latitude: number | null;
  longitude: number | null;
  status: ClinicStatus;
  verification_status: VerificationStatus;
  visibility: ClinicVisibility;
  average_rating: number | null;
  review_count: number;
  owner_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClinicOperatingHours {
  id: number;
  clinic_id: number;
  day_of_week: number; // 0=Sunday, 6=Saturday
  open_time: string;
  close_time: string;
  is_closed: boolean;
}

export interface ClinicSpecialty {
  id: number;
  clinic_id: number;
  specialty: string;
}

export interface ClinicHmo {
  id: number;
  clinic_id: number;
  hmo_id: number;
}

export interface ClinicImage {
  id: number;
  clinic_id: number;
  image_url: string;
  category: "exterior" | "reception" | "consultation_room" | "ward" | "laboratory";
  label: string | null;
  image_review_status: "pending" | "approved" | "rejected";
  created_at: string;
}
