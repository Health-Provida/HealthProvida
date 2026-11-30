export interface Review {
  id: number;
  clinic_id: number;
  patient_id: string;
  overall_rating: number;
  friendliness_rating: number | null;
  wait_time_rating: number | null;
  care_quality_rating: number | null;
  cleanliness_rating: number | null;
  comment: string | null;
  is_flagged: boolean;
  moderation_status: "pending" | "approved" | "rejected";
  provider_reply: string | null;
  provider_reply_at: string | null;
  created_at: string;
}
