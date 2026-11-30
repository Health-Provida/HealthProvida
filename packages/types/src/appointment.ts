export type AppointmentStatus =
  | "confirmed"
  | "checked_in"
  | "in_consultation"
  | "completed"
  | "cancelled"
  | "no_show";

export type PaymentStatus = "pending" | "completed" | "failed" | "refunded";
export type PayerType = "direct_pay" | "hmo";
export type ConsultationType = "physical" | "telemedicine";

export interface AppointmentSlot {
  id: number;
  clinic_id: number;
  slot_date: string;
  slot_time: string;
  is_booked: boolean;
  doctor_id: string | null;
  created_at: string;
}

export interface Appointment {
  id: number;
  clinic_id: number;
  patient_id: string;
  slot_id: number | null;
  appointment_date: string;
  appointment_time: string;
  status: AppointmentStatus;
  payment_status: PaymentStatus;
  payer_type: PayerType;
  consultation_type: ConsultationType;
  amount: number | null;
  transaction_id: string | null;
  booking_ref: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}
