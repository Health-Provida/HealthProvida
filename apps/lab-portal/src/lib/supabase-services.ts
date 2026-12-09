import { supabase } from "./supabase";
import type {
  Order,
  Sample,
  LabResult,
  ResultRow,
  CatalogTest,
  OrderStatus,
  SampleStatus,
  ResultStatus,
  CollectionType,
} from "./lab-data";

// ─── Helpers ──────────────────────────────────────────────────

function assert(client: typeof supabase): asserts client is NonNullable<typeof supabase> {
  if (!client) throw new Error("Supabase client is not initialised");
}

// ─── Mapper functions (snake_case DB → camelCase TS) ─────────

/* eslint-disable @typescript-eslint/no-explicit-any */

function mapTestItem(row: any): { name: string; price: number } {
  return { name: row.test_name ?? row.name, price: row.price };
}

function mapOrder(row: any): Order {
  return {
    reference: row.order_number,
    id: String(row.id),
    patientId: row.patient_id,
    patientName: row.patient?.full_name || row.patient_id,
    age: row.patient?.date_of_birth
      ? Math.floor((Date.now() - Date.parse(row.patient.date_of_birth)) / 31557600000)
      : undefined,
    gender: row.patient?.gender ?? "—",
    phone: row.patient?.phone ?? "",
    payer: row.payer,
    tests: (row.lab_order_tests ?? []).map(mapTestItem),
    collection: row.collection_type as CollectionType,
    address: row.collection_address ?? undefined,
    branch: row.lab_branches?.name ?? undefined,
    collectionDate: row.collection_date,
    collectionTime: row.collection_time,
    instructions: row.instructions ?? undefined,
    status: row.status as OrderStatus,
    orderedAt: row.created_at,
    sampleId: row.sample_id ?? undefined,
  };
}

function mapSample(row: any): Sample {
  return {
    reference: row.sample_number,
    id: String(row.id),
    orderId: String(row.order_id),
    patientName: row.patient?.full_name || row.patient_id,
    test: row.test_name,
    collection: row.collection_type as CollectionType,
    collectionTime: row.lab_orders?.collection_time ?? "",
    status: row.status as SampleStatus,
  };
}

function mapResultRow(row: any): ResultRow {
  return {
    analyte: row.analyte,
    value: row.value,
    range: row.ref_range,
    flag: row.flag,
  };
}

function mapResult(row: any): LabResult {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    patientName: row.patient?.full_name || row.patient_id,
    patientId: row.patient_id,
    test: row.test_name,
    sampleId: row.lab_samples?.sample_number ?? String(row.sample_id),
    status: row.status as ResultStatus,
    reportPath: row.report_url,
    updatedAt: row.updated_at,
    date: row.published_at ?? row.created_at,
    summary: row.summary ?? "",
    comment: row.comment ?? "",
    rows: (row.lab_result_rows ?? [])
      .sort((a: { sort_order: number }, b: { sort_order: number }) => a.sort_order - b.sort_order)
      .map(mapResultRow),
  };
}

function mapTest(row: any): CatalogTest {
  return {
    id: String(row.id),
    name: row.name,
    category: row.category,
    labPrice: row.lab_price,
    hpPrice: row.hp_price,
    homeCollection: row.home_collection,
    active: row.is_active,
  };
}

/* eslint-enable @typescript-eslint/no-explicit-any */

// ─── Orders ───────────────────────────────────────────────────

export async function getOrders(labId: string): Promise<Order[]> {
  assert(supabase);
  const { data, error } = await supabase
    .from("lab_orders")
    .select(
      "*, patient:profiles!patient_id(full_name,phone,date_of_birth), lab_branches(name), lab_order_tests(test_name, price)",
    )
    .eq("lab_id", labId)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map(mapOrder);
}

export async function getOrderById(orderId: string): Promise<Order | null> {
  assert(supabase);
  const { data, error } = await supabase
    .from("lab_orders")
    .select(
      "*, patient:profiles!patient_id(full_name,phone,date_of_birth), lab_branches(name), lab_order_tests(test_name, price)",
    )
    .eq("id", orderId)
    .single();
  if (error) {
    throw new Error(error.message);
  }
  return data ? mapOrder(data) : null;
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
): Promise<Order | null> {
  assert(supabase);
  const { data, error } = await supabase
    .from("lab_orders")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", orderId)
    .select(
      "*, patient:profiles!patient_id(full_name,phone,date_of_birth), lab_branches(name), lab_order_tests(test_name, price)",
    )
    .single();
  if (error) {
    throw new Error(error.message);
  }
  return data ? mapOrder(data) : null;
}

// ─── Samples ──────────────────────────────────────────────────

export async function getSamples(labId: string): Promise<Sample[]> {
  assert(supabase);
  const { data, error } = await supabase
    .from("lab_samples")
    .select("*, patient:profiles!patient_id(full_name),lab_orders(collection_time)")
    .eq("lab_id", labId)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map(mapSample);
}

export async function updateSampleStatus(
  sampleId: string,
  status: SampleStatus,
): Promise<Sample | null> {
  assert(supabase);
  const { data, error } = await supabase
    .from("lab_samples")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", sampleId)
    .select()
    .single();
  if (error) {
    throw new Error(error.message);
  }
  return data ? mapSample(data) : null;
}

// ─── Results ──────────────────────────────────────────────────

export async function getResults(labId: string): Promise<LabResult[]> {
  assert(supabase);
  const { data, error } = await supabase
    .from("lab_results")
    .select(
      "*, patient:profiles!patient_id(full_name), lab_samples(sample_number), lab_result_rows(*)",
    )
    .eq("lab_id", labId)
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map(mapResult);
}

export async function getResultById(resultId: string): Promise<LabResult | null> {
  assert(supabase);
  const { data, error } = await supabase
    .from("lab_results")
    .select(
      "*, patient:profiles!patient_id(full_name), lab_samples(sample_number), lab_result_rows(*)",
    )
    .eq("id", resultId)
    .single();
  if (error) {
    throw new Error(error.message);
  }
  return data ? mapResult(data) : null;
}

export async function saveResult(result: LabResult, reportPath: string | null = null) {
  assert(supabase);
  const { error } = await supabase.rpc("save_lab_report", {
    result_key: result.id,
    report_summary: result.summary,
    interpretation: result.comment,
    analytes: result.rows,
    report_path: reportPath,
    expected_version: result.updatedAt,
  });
  if (error) throw new Error(error.message);
}

// ─── Test Catalog ─────────────────────────────────────────────

export async function getTests(labId: string): Promise<CatalogTest[]> {
  assert(supabase);
  const { data, error } = await supabase
    .from("lab_test_catalog")
    .select("*")
    .eq("lab_id", labId)
    .order("name", { ascending: true });
  if (error) {
    throw new Error(error.message);
  }
  return (data ?? []).map(mapTest);
}

export async function upsertTest(
  labId: string,
  test: Partial<CatalogTest>,
): Promise<CatalogTest | null> {
  assert(supabase);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row: Record<string, any> = { lab_id: labId };

  if (test.name !== undefined) row.name = test.name;
  if (test.category !== undefined) row.category = test.category;
  if (test.labPrice !== undefined) row.lab_price = test.labPrice;
  if (test.hpPrice !== undefined) row.hp_price = test.hpPrice;
  if (test.homeCollection !== undefined) row.home_collection = test.homeCollection;
  if (test.active !== undefined) row.is_active = test.active;

  const catalog = supabase.from("lab_test_catalog");
  const { data, error } = await (
    test.id ? catalog.update(row).eq("id", test.id) : catalog.insert(row)
  )
    .select()
    .single();
  if (error) {
    throw new Error(error.message);
  }
  return data ? mapTest(data) : null;
}

export async function toggleTestActive(
  testId: string,
  active: boolean,
): Promise<CatalogTest | null> {
  assert(supabase);
  const { data, error } = await supabase
    .from("lab_test_catalog")
    .update({ is_active: active, updated_at: new Date().toISOString() })
    .eq("id", testId)
    .select()
    .single();
  if (error) {
    throw new Error(error.message);
  }
  return data ? mapTest(data) : null;
}

// ─── Patients (derived from orders) ──────────────────────────
