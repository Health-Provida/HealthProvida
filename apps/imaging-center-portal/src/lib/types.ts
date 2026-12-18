export type AppointmentStatus =
  "Confirmed" | "Checked in" | "Attended" | "Rescheduled" | "Cancelled" | "No-show";

export type OrderStatus =
  "New" | "Accepted" | "Scan performed" | "Processing" | "Result ready" | "Completed" | "Cancelled";

export type Appointment = {
  id: string;
  code: string;
  patient: string;
  service: string;
  location: string;
  date: string;
  time: string;
  status: AppointmentStatus;
  payment: string;
  hmo: string;
  orderId?: string;
};

export type ImagingOrder = {
  id: string;
  appointmentId: string;
  patient: string;
  service: string;
  location: string;
  scheduled: string;
  status: OrderStatus;
  turnaround: string;
  resultUploaded: boolean;
  resultPath: string | null;
};

export type ImagingService = {
  id: string;
  name: string;
  category: string;
  location: string;
  price: number;
  duration: number;
  turnaround: string;
  active: boolean;
  confirmed: boolean;
};

export type Notice = {
  id: string;
  title: string;
  detail: string;
  time: string;
  unread: boolean;
  view: string;
};
