export interface HMO {
  id: number;
  name: string;
  short_name: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Tariff {
  id: number;
  service: string;
  code: string;
  category: "consultation" | "laboratory" | "procedures";
  region: string;
  state: string;
  benchmark: number;
  min: number;
  max: number;
  status: "active" | "draft" | "under_review" | "retired";
  effective_date: string;
  updated_at: string;
  updated_by: string | null;
}

export interface AdminAuditLog {
  id: number;
  admin_id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  previous_value: string | null;
  new_value: string | null;
  created_at: string;
}

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  is_read: boolean;
  responded_at: string | null;
  created_at: string;
}

export interface ProviderApplication {
  id: number;
  user_id: string;
  clinic_name: string;
  facility_type: string;
  address: string;
  city: string;
  state: string;
  phone: string;
  email: string;
  registration_number: string | null;
  status: "pending" | "approved" | "rejected";
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  created_at: string;
}
