export type AppointmentStatus =
  | "Confirmed"
  | "Checked in"
  | "Attended"
  | "Rescheduled"
  | "Cancelled"
  | "No-show";

export type OrderStatus =
  | "New"
  | "Accepted"
  | "Scan performed"
  | "Processing"
  | "Result ready"
  | "Completed"
  | "Cancelled";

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

const dayAt = (offset: number, hour: number, minute = 0) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
};

export const initialAppointments: Appointment[] = [
  { id: "APT-2048", code: "B8K2Q1", patient: "Nneka Okafor", service: "MRI Brain", location: "Wuse", date: dayAt(0, 9), time: "09:00", status: "Confirmed", payment: "Paid online", hmo: "Pending", orderId: "IMG-7812" },
  { id: "APT-2049", code: "M4R7T9", patient: "Musa Ibrahim", service: "CT Abdomen", location: "Wuse", date: dayAt(0, 10, 30), time: "10:30", status: "Checked in", payment: "Paid online", hmo: "Eligible", orderId: "IMG-7813" },
  { id: "APT-2050", code: "P6D3X8", patient: "Zainab Bello", service: "Abdominal Ultrasound", location: "Gwarinpa", date: dayAt(0, 12), time: "12:00", status: "Confirmed", payment: "Pay at facility", hmo: "—", orderId: "IMG-7814" },
  { id: "APT-2051", code: "K9F2A5", patient: "Chidi Eze", service: "Chest X-ray", location: "Wuse", date: dayAt(0, 13, 30), time: "13:30", status: "Confirmed", payment: "Paid online", hmo: "—", orderId: "IMG-7815" },
  { id: "APT-2052", code: "R3W8L6", patient: "Amina Yusuf", service: "Pelvic Ultrasound", location: "Gwarinpa", date: dayAt(1, 9, 30), time: "09:30", status: "Confirmed", payment: "HMO", hmo: "Eligible", orderId: "IMG-7816" },
  { id: "APT-2053", code: "T5N1C4", patient: "Emeka Obi", service: "MRI Lumbar Spine", location: "Wuse", date: dayAt(1, 11), time: "11:00", status: "Rescheduled", payment: "Paid online", hmo: "—", orderId: "IMG-7817" },
  { id: "APT-2054", code: "J7H4B2", patient: "Fatima Adamu", service: "Mammography", location: "Gwarinpa", date: dayAt(2, 10), time: "10:00", status: "Confirmed", payment: "Paid online", hmo: "Pending" },
  { id: "APT-2055", code: "V2Q6E9", patient: "Tunde Adebayo", service: "CT Chest", location: "Wuse", date: dayAt(-1, 14), time: "14:00", status: "Attended", payment: "Paid online", hmo: "—", orderId: "IMG-7818" },
  { id: "APT-2056", code: "C4L8G1", patient: "Grace Nwosu", service: "X-ray Knee", location: "Gwarinpa", date: dayAt(-1, 15, 30), time: "15:30", status: "No-show", payment: "Paid online", hmo: "—" },
  { id: "APT-2057", code: "A6S2U3", patient: "Ibrahim Sani", service: "Renal Ultrasound", location: "Wuse", date: dayAt(-3, 10), time: "10:00", status: "Attended", payment: "HMO", hmo: "Eligible", orderId: "IMG-7819" },
  { id: "APT-2058", code: "D1Y5P7", patient: "Ngozi Chukwu", service: "MRI Knee", location: "Wuse", date: dayAt(3, 12, 30), time: "12:30", status: "Confirmed", payment: "Pending", hmo: "—" },
  { id: "APT-2059", code: "E8Z3N6", patient: "Sadiq Lawal", service: "CT Sinuses", location: "Gwarinpa", date: dayAt(4, 9), time: "09:00", status: "Confirmed", payment: "Paid online", hmo: "—" },
];

export const initialOrders: ImagingOrder[] = [
  { id: "IMG-7812", appointmentId: "APT-2048", patient: "Nneka Okafor", service: "MRI Brain", location: "Wuse", scheduled: "Today · 09:00", status: "Accepted", turnaround: "24 hours", resultUploaded: false },
  { id: "IMG-7813", appointmentId: "APT-2049", patient: "Musa Ibrahim", service: "CT Abdomen", location: "Wuse", scheduled: "Today · 10:30", status: "Scan performed", turnaround: "48 hours", resultUploaded: false },
  { id: "IMG-7814", appointmentId: "APT-2050", patient: "Zainab Bello", service: "Abdominal Ultrasound", location: "Gwarinpa", scheduled: "Today · 12:00", status: "New", turnaround: "Same day", resultUploaded: false },
  { id: "IMG-7815", appointmentId: "APT-2051", patient: "Chidi Eze", service: "Chest X-ray", location: "Wuse", scheduled: "Today · 13:30", status: "New", turnaround: "Same day", resultUploaded: false },
  { id: "IMG-7816", appointmentId: "APT-2052", patient: "Amina Yusuf", service: "Pelvic Ultrasound", location: "Gwarinpa", scheduled: "Tomorrow · 09:30", status: "Accepted", turnaround: "Same day", resultUploaded: false },
  { id: "IMG-7817", appointmentId: "APT-2053", patient: "Emeka Obi", service: "MRI Lumbar Spine", location: "Wuse", scheduled: "Tomorrow · 11:00", status: "Processing", turnaround: "48 hours", resultUploaded: false },
  { id: "IMG-7818", appointmentId: "APT-2055", patient: "Tunde Adebayo", service: "CT Chest", location: "Wuse", scheduled: "Yesterday · 14:00", status: "Result ready", turnaround: "Completed", resultUploaded: true },
  { id: "IMG-7819", appointmentId: "APT-2057", patient: "Ibrahim Sani", service: "Renal Ultrasound", location: "Wuse", scheduled: "3 days ago · 10:00", status: "Completed", turnaround: "Completed", resultUploaded: true },
];

export const initialServices: ImagingService[] = [
  { id: "SVC-01", name: "MRI Brain", category: "MRI", location: "Wuse", price: 85000, duration: 45, turnaround: "24 hours", active: true, confirmed: true },
  { id: "SVC-02", name: "MRI Lumbar Spine", category: "MRI", location: "Wuse", price: 95000, duration: 50, turnaround: "48 hours", active: true, confirmed: true },
  { id: "SVC-03", name: "MRI Knee", category: "MRI", location: "Wuse", price: 90000, duration: 45, turnaround: "48 hours", active: true, confirmed: false },
  { id: "SVC-04", name: "CT Abdomen", category: "CT scan", location: "Wuse", price: 72000, duration: 30, turnaround: "48 hours", active: true, confirmed: true },
  { id: "SVC-05", name: "CT Chest", category: "CT scan", location: "Wuse", price: 68000, duration: 25, turnaround: "24 hours", active: true, confirmed: true },
  { id: "SVC-06", name: "CT Sinuses", category: "CT scan", location: "Gwarinpa", price: 52000, duration: 20, turnaround: "24 hours", active: true, confirmed: false },
  { id: "SVC-07", name: "Chest X-ray", category: "X-ray", location: "Wuse", price: 18000, duration: 15, turnaround: "Same day", active: true, confirmed: true },
  { id: "SVC-08", name: "X-ray Knee", category: "X-ray", location: "Gwarinpa", price: 16000, duration: 15, turnaround: "Same day", active: true, confirmed: true },
  { id: "SVC-09", name: "Abdominal Ultrasound", category: "Ultrasound", location: "Gwarinpa", price: 28000, duration: 30, turnaround: "Same day", active: true, confirmed: true },
  { id: "SVC-10", name: "Pelvic Ultrasound", category: "Ultrasound", location: "Gwarinpa", price: 25000, duration: 30, turnaround: "Same day", active: true, confirmed: true },
  { id: "SVC-11", name: "Renal Ultrasound", category: "Ultrasound", location: "Wuse", price: 26000, duration: 25, turnaround: "Same day", active: true, confirmed: false },
  { id: "SVC-12", name: "Mammography", category: "Mammography", location: "Gwarinpa", price: 42000, duration: 35, turnaround: "24 hours", active: true, confirmed: true },
];

export const initialNotices: Notice[] = [
  { id: "N-1", title: "New scan booking", detail: "Nneka Okafor · MRI Brain · Wuse", time: "8 min ago", unread: true, view: "appointments" },
  { id: "N-2", title: "Result ready to upload", detail: "2 imaging orders need attention", time: "24 min ago", unread: true, view: "orders" },
  { id: "N-3", title: "Weekly availability reminder", detail: "Confirm next week's open slots", time: "2 hours ago", unread: true, view: "schedule" },
  { id: "N-4", title: "Price confirmation due", detail: "3 services need a pricing check", time: "Yesterday", unread: false, view: "services" },
  { id: "N-5", title: "Payout scheduled", detail: "₦186,400 expected on Friday", time: "Yesterday", unread: false, view: "payments" },
  { id: "N-6", title: "Verification update", detail: "Your documents are under review", time: "2 days ago", unread: false, view: "verification" },
];

export const initialTransactions = [
  { id: "TX-09318", booking: "APT-2055", patient: "Tunde Adebayo", service: "CT Chest", amount: 68000, fee: 700, status: "Settled", date: "Today, 08:42" },
  { id: "TX-09317", booking: "APT-2049", patient: "Musa Ibrahim", service: "CT Abdomen", amount: 72000, fee: 700, status: "Paid", date: "Today, 08:10" },
  { id: "TX-09316", booking: "APT-2048", patient: "Nneka Okafor", service: "MRI Brain", amount: 85000, fee: 700, status: "Paid", date: "Yesterday" },
  { id: "TX-09315", booking: "APT-2057", patient: "Ibrahim Sani", service: "Renal Ultrasound", amount: 26000, fee: 700, status: "Settled", date: "Yesterday" },
  { id: "TX-09314", booking: "APT-2053", patient: "Emeka Obi", service: "MRI Lumbar Spine", amount: 95000, fee: 700, status: "Paid", date: "16 Dec" },
  { id: "TX-09313", booking: "APT-2056", patient: "Grace Nwosu", service: "X-ray Knee", amount: 16000, fee: 700, status: "Refund pending", date: "16 Dec" },
  { id: "TX-09312", booking: "APT-2052", patient: "Amina Yusuf", service: "Pelvic Ultrasound", amount: 25000, fee: 0, status: "HMO", date: "15 Dec" },
  { id: "TX-09311", booking: "APT-2051", patient: "Chidi Eze", service: "Chest X-ray", amount: 18000, fee: 700, status: "Paid", date: "15 Dec" },
];

export const initialReviews = [
  { id: "REV-1", name: "Amaka O.", service: "MRI Brain", month: "December 2026", rating: 5, comment: "The team explained each step clearly and the appointment started on time.", responded: false },
  { id: "REV-2", name: "Daniel U.", service: "Chest X-ray", month: "December 2026", rating: 4, comment: "Friendly staff and a clean facility. Finding the entrance took a little time.", responded: true },
  { id: "REV-3", name: "Hauwa M.", service: "Pelvic Ultrasound", month: "November 2026", rating: 5, comment: "Very professional service. I felt comfortable throughout my visit.", responded: false },
  { id: "REV-4", name: "Peter C.", service: "CT Abdomen", month: "November 2026", rating: 4, comment: "Quick process and helpful front desk staff.", responded: false },
  { id: "REV-5", name: "Binta A.", service: "Mammography", month: "October 2026", rating: 5, comment: "Everything was explained before we started. Thank you.", responded: true },
  { id: "REV-6", name: "Samuel N.", service: "MRI Lumbar Spine", month: "October 2026", rating: 3, comment: "Good care, though the wait was longer than expected.", responded: false },
];

export const initialStaff = [
  { id: "ST-1", name: "Dr. Adaeze Eze", role: "Provider Owner", location: "Wuse · Gwarinpa", status: "Active" },
  { id: "ST-2", name: "Chika Nwankwo", role: "Provider Staff / Front Desk", location: "Wuse", status: "Active" },
  { id: "ST-3", name: "Daniel Okoro", role: "Imaging Staff", location: "Wuse", status: "Active" },
  { id: "ST-4", name: "Maryam Sani", role: "Provider Staff / Front Desk", location: "Gwarinpa", status: "Active" },
  { id: "ST-5", name: "Samuel James", role: "Imaging Staff", location: "Gwarinpa", status: "Invitation sent" },
];

export const initialTickets = [
  { id: "HP-28491", subject: "Booking time clarification", category: "Booking issue", status: "Open", priority: "Normal", created: "Today" },
  { id: "HP-28107", subject: "Update facility contact number", category: "Profile support", status: "Resolved", priority: "Low", created: "12 Dec" },
];