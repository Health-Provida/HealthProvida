export type LabOrderStatus = "new" | "sample_collected" | "processing" | "completed" | "cancelled";
export type LabResultStatus = "draft" | "verified" | "published";
export type LabStaffRole = "lab_admin" | "lab_scientist" | "lab_technician" | "lab_phlebotomist";

export interface LabTestCatalog {
  id: number;
  lab_id: number | null;
  name: string;
  category: string;
  hp_price: number;
  lab_price: number | null;
  home_collection: boolean;
  is_active: boolean;
  turnaround_hours: number | null;
  created_at: string;
}

export interface LabOrder {
  id: number;
  order_number: string;
  patient_id: string;
  lab_id: number;
  test_ids: number[];
  status: LabOrderStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface LabSample {
  id: number;
  sample_number: string;
  lab_order_id: number;
  collected_by: string | null;
  collected_at: string | null;
  sample_type: string | null;
  status: "pending" | "collected" | "received" | "rejected";
  created_at: string;
}

export interface LabResult {
  id: number;
  lab_order_id: number;
  test_id: number;
  result_value: string | null;
  reference_range: string | null;
  unit: string | null;
  is_abnormal: boolean;
  status: LabResultStatus;
  verified_by: string | null;
  verified_at: string | null;
  report_url: string | null;
  created_at: string;
}

export interface LabStaff {
  id: number;
  user_id: string;
  lab_id: number;
  role: LabStaffRole;
  full_name: string;
  created_at: string;
}
