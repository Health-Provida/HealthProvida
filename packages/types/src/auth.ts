export type UserRole = "patient" | "provider" | "admin" | "super_admin" | "lab_staff";

export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  role: UserRole;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}
