export type OrderStatus =
  "new" | "awaiting_sample" | "processing" | "results_ready" | "completed" | "cancelled";

export type SampleStatus = "awaiting" | "collected" | "processing" | "completed";
export type ResultStatus = "pending" | "processing" | "review" | "published";
export type CollectionType = "home" | "walkin";

export interface TestItem {
  name: string;
  price: number;
}

export interface Order {
  visit?: import("./lab-workflow").Visit;
  acceptedAt?: string;
  referral?: boolean | null;
  cancelReason?: string;
  reference: string;
  id: string;
  patientId: string;
  patientName: string;
  age?: number;
  gender: string;
  phone: string;
  payer: string;
  tests: TestItem[];
  collection: CollectionType;
  address?: string;
  branch?: string;
  collectionDate: string;
  collectionTime: string;
  instructions?: string;
  status: OrderStatus;
  orderedAt: string;
  sampleId?: string;
}

export interface Sample {
  specimen?: string;
  collectedAt?: string;
  reference: string;
  id: string;
  orderId: string;
  patientName: string;
  test: string;
  collection: CollectionType;
  collectionTime: string;
  status: SampleStatus;
}

export interface ResultRow {
  analyte: string;
  value: string;
  range: string;
  flag: "Normal" | "High" | "Low" | "Critical";
}

export interface LabResult {
  reportPath?: string;
  updatedAt?: string;
  id: string;
  orderId: string;
  patientName: string;
  patientId: string;
  test: string;
  sampleId: string;
  status: ResultStatus;
  date: string;
  summary: string;
  comment: string;
  rows: ResultRow[];
}

export interface CatalogTest {
  masterId?: number;
  id: string;
  name: string;
  category: string;
  labPrice: number;
  hpPrice: number;
  homeCollection: boolean;
  active: boolean;
}

export interface Patient {
  id: string;
  name: string;
  age?: number;
  gender: string;
  phone: string;
  payer: string;
  lastTest: string;
  lastOrder: string;
  collection: CollectionType;
  status: "Active" | "Inactive";
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  time: string;
  type: "info" | "success";
  read: boolean;
}

export interface ActivityItem {
  id: string;
  title: string;
  meta: string;
  type: "info" | "success";
}

export const orderStatusLabel: Record<OrderStatus, string> = {
  new: "New",
  awaiting_sample: "Awaiting sample",
  processing: "Processing",
  results_ready: "Results ready",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const sampleStatusLabel: Record<SampleStatus, string> = {
  awaiting: "Awaiting collection",
  collected: "Collected",
  processing: "Processing",
  completed: "Completed",
};

export const resultStatusLabel: Record<ResultStatus, string> = {
  pending: "Pending",
  processing: "Processing",
  review: "Ready for review",
  published: "Published",
};

export const formatNaira = (value: number) =>
  "₦" + value.toLocaleString("en-NG", { maximumFractionDigits: 2 });

export const orderTotal = (order: Order) =>
  order.visit?.quote.total ?? order.tests.reduce((sum, t) => sum + t.price, 0);
