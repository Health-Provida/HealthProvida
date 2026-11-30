export interface Conversation {
  id: number;
  clinic_id: number;
  patient_id: string;
  subject: string | null;
  last_message_at: string | null;
  is_read_by_clinic: boolean;
  is_read_by_patient: boolean;
  created_at: string;
}

export interface Message {
  id: number;
  conversation_id: number;
  sender_id: string;
  sender_role: "patient" | "provider";
  content: string;
  created_at: string;
}
