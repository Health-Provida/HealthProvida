import { supabase } from "./supabase";
import type {
  Order,
  Sample,
  LabResult,
  ResultRow,
  CatalogTest,
  Patient,
  OrderStatus,
  SampleStatus,
  ResultStatus,
  CollectionType,
} from "./lab-data";

// ─── Helpers ──────────────────────────────────────────────────

function assert(
  client: typeof supabase,
): asserts client is NonNullable<typeof supabase> {
  if (!client) throw new Error("Supabase client is not initialised");
}

// ─── Mapper functions (snake_case DB → camelCase TS) ─────────

/* eslint-disable @typescript-eslint/no-explicit-any */

function mapTestItem(row: any): { name: string; price: number } {
  return { name: row.test_name ?? row.name, price: row.price };
}

function mapOrder(row: any): Order {
  return {
    id: row.id,
    patientId: row.patient_id,
    patientName: row.patient_name,
    age: row.age,
    gender: row.gender,
    phone: row.phone,
    payer: row.payer,
    tests: (row.lab_order_tests ?? []).map(mapTestItem),
    collection: row.collection as CollectionType,
    address: row.address ?? undefined,
    branch: row.branch ?? undefined,
    collectionDate: row.collection_date,
    collectionTime: row.collection_time,
    instructions: row.instructions ?? undefined,
    status: row.status as OrderStatus,
    orderedAt: row.ordered_at,
    sampleId: row.sample_id ?? undefined,
  };
}

function mapSample(row: any): Sample {
  return {
    id: row.id,
    orderId: row.order_id,
    patientName: row.patient_name,
    test: row.test,
    collection: row.collection as CollectionType,
    collectionTime: row.collection_time,
    status: row.status as SampleStatus,
  };
}

function mapResultRow(row: any): ResultRow {
  return {
    analyte: row.analyte,
    value: row.value,
    range: row.range,
    flag: row.flag,
  };
}

function mapResult(row: any): LabResult {
  return {
    id: row.id,
    orderId: row.order_id,
    patientName: row.patient_name,
    patientId: row.patient_id,
    test: row.test,
    sampleId: row.sample_id,
    status: row.status as ResultStatus,
    date: row.date,
    summary: row.summary ?? "",
    comment: row.comment ?? "",
    rows: (row.lab_result_rows ?? row.rows ?? []).map(mapResultRow),
  };
}

function mapTest(row: any): CatalogTest {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    labPrice: row.lab_price,
    hpPrice: row.hp_price,
    homeCollection: row.home_collection,
    active: row.active,
  };
}

function mapPatient(row: any): Patient {
  return {
    id: row.id,
    name: row.name ?? row.patient_name,
    age: row.age,
    gender: row.gender,
    phone: row.phone,
    payer: row.payer,
    lastTest: row.last_test,
    lastOrder: row.last_order,
    collection: row.collection as CollectionType,
    status: row.status as "Active" | "Inactive",
  };
}

/* eslint-enable @typescript-eslint/no-explicit-any */

// ─── Orders ───────────────────────────────────────────────────

export async function getOrders(labId: string): Promise<Order[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("lab_orders")
    .select("*, lab_order_tests(test_name, price)")
    .eq("lab_id", labId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("getOrders:", error.message);
    return [];
  }
  return (data ?? []).map(mapOrder);
}

export async function getOrderById(orderId: string): Promise<Order | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("lab_orders")
    .select("*, lab_order_tests(test_name, price)")
    .eq("id", orderId)
    .single();
  if (error) {
    console.error("getOrderById:", error.message);
    return null;
  }
  return data ? mapOrder(data) : null;
}

export async function updateOrderStatus(
  orderId: string,
  status: OrderStatus,
): Promise<Order | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("lab_orders")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", orderId)
    .select("*, lab_order_tests(test_name, price)")
    .single();
  if (error) {
    console.error("updateOrderStatus:", error.message);
    return null;
  }
  return data ? mapOrder(data) : null;
}

// ─── Samples ──────────────────────────────────────────────────

export async function getSamples(labId: string): Promise<Sample[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("lab_samples")
    .select("*")
    .eq("lab_id", labId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("getSamples:", error.message);
    return [];
  }
  return (data ?? []).map(mapSample);
}

export async function createSample(
  orderId: string,
  labId: string,
): Promise<Sample | null> {
  if (!supabase) return null;

  // Fetch the order to populate sample fields
  const order = await getOrderById(orderId);
  if (!order) return null;

  const testName = order.tests.length > 0 ? order.tests[0].name : "";

  const { data, error } = await supabase
    .from("lab_samples")
    .insert({
      order_id: orderId,
      lab_id: labId,
      patient_name: order.patientName,
      test: testName,
      collection: order.collection,
      collection_time: order.collectionTime,
      status: "awaiting" as SampleStatus,
    })
    .select()
    .single();
  if (error) {
    console.error("createSample:", error.message);
    return null;
  }
  return data ? mapSample(data) : null;
}

export async function updateSampleStatus(
  sampleId: string,
  status: SampleStatus,
): Promise<Sample | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("lab_samples")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", sampleId)
    .select()
    .single();
  if (error) {
    console.error("updateSampleStatus:", error.message);
    return null;
  }
  return data ? mapSample(data) : null;
}

// ─── Results ──────────────────────────────────────────────────

export async function getResults(labId: string): Promise<LabResult[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("lab_results")
    .select("*, lab_result_rows(*)")
    .eq("lab_id", labId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("getResults:", error.message);
    return [];
  }
  return (data ?? []).map(mapResult);
}

export async function getResultById(
  resultId: string,
): Promise<LabResult | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("lab_results")
    .select("*, lab_result_rows(*)")
    .eq("id", resultId)
    .single();
  if (error) {
    console.error("getResultById:", error.message);
    return null;
  }
  return data ? mapResult(data) : null;
}

export async function updateResult(
  resultId: string,
  patch: Partial<LabResult>,
): Promise<LabResult | null> {
  if (!supabase) return null;

  // Map camelCase patch keys to snake_case DB columns
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbPatch: Record<string, any> = {};
  if (patch.orderId !== undefined) dbPatch.order_id = patch.orderId;
  if (patch.patientName !== undefined)
    dbPatch.patient_name = patch.patientName;
  if (patch.patientId !== undefined) dbPatch.patient_id = patch.patientId;
  if (patch.test !== undefined) dbPatch.test = patch.test;
  if (patch.sampleId !== undefined) dbPatch.sample_id = patch.sampleId;
  if (patch.status !== undefined) dbPatch.status = patch.status;
  if (patch.date !== undefined) dbPatch.date = patch.date;
  if (patch.summary !== undefined) dbPatch.summary = patch.summary;
  if (patch.comment !== undefined) dbPatch.comment = patch.comment;
  dbPatch.updated_at = new Date().toISOString();

  const { data, error } = await supabase
    .from("lab_results")
    .update(dbPatch)
    .eq("id", resultId)
    .select("*, lab_result_rows(*)")
    .single();
  if (error) {
    console.error("updateResult:", error.message);
    return null;
  }

  // If rows were included in the patch, upsert them separately
  if (patch.rows) {
    // Delete existing rows and re-insert
    await supabase.from("lab_result_rows").delete().eq("result_id", resultId);
    const rowInserts = patch.rows.map((r) => ({
      result_id: resultId,
      analyte: r.analyte,
      value: r.value,
      range: r.range,
      flag: r.flag,
    }));
    await supabase.from("lab_result_rows").insert(rowInserts);
  }

  return data ? mapResult(data) : null;
}

export async function updateResultStatus(
  resultId: string,
  status: ResultStatus,
): Promise<LabResult | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("lab_results")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", resultId)
    .select("*, lab_result_rows(*)")
    .single();
  if (error) {
    console.error("updateResultStatus:", error.message);
    return null;
  }
  return data ? mapResult(data) : null;
}

export async function publishResult(
  resultId: string,
): Promise<LabResult | null> {
  return updateResultStatus(resultId, "published");
}

// ─── Test Catalog ─────────────────────────────────────────────

export async function getTests(labId: string): Promise<CatalogTest[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("lab_test_catalog")
    .select("*")
    .eq("lab_id", labId)
    .order("name", { ascending: true });
  if (error) {
    console.error("getTests:", error.message);
    return [];
  }
  return (data ?? []).map(mapTest);
}

export async function upsertTest(
  labId: string,
  test: Partial<CatalogTest>,
): Promise<CatalogTest | null> {
  if (!supabase) return null;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const row: Record<string, any> = { lab_id: labId };
  if (test.id !== undefined) row.id = test.id;
  if (test.name !== undefined) row.name = test.name;
  if (test.category !== undefined) row.category = test.category;
  if (test.labPrice !== undefined) row.lab_price = test.labPrice;
  if (test.hpPrice !== undefined) row.hp_price = test.hpPrice;
  if (test.homeCollection !== undefined)
    row.home_collection = test.homeCollection;
  if (test.active !== undefined) row.active = test.active;

  const { data, error } = await supabase
    .from("lab_test_catalog")
    .upsert(row, { onConflict: "id" })
    .select()
    .single();
  if (error) {
    console.error("upsertTest:", error.message);
    return null;
  }
  return data ? mapTest(data) : null;
}

export async function toggleTestActive(
  testId: string,
  active: boolean,
): Promise<CatalogTest | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("lab_test_catalog")
    .update({ active, updated_at: new Date().toISOString() })
    .eq("id", testId)
    .select()
    .single();
  if (error) {
    console.error("toggleTestActive:", error.message);
    return null;
  }
  return data ? mapTest(data) : null;
}

// ─── Patients (derived from orders) ──────────────────────────

export async function getPatients(labId: string): Promise<Patient[]> {
  if (!supabase) return [];

  // Try a dedicated patients view/table first; fall back to deriving from orders
  const { data, error } = await supabase
    .from("lab_orders")
    .select("*")
    .eq("lab_id", labId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("getPatients:", error.message);
    return [];
  }

  // Deduplicate by patient_id, keeping the most recent order per patient
  const seen = new Map<string, Patient>();
  for (const row of data ?? []) {
    if (seen.has(row.patient_id)) continue;
    const testNames =
      row.lab_order_tests?.map((t: { test_name: string }) => t.test_name) ?? [];
    seen.set(row.patient_id, {
      id: row.patient_id,
      name: row.patient_name,
      age: row.age,
      gender: row.gender,
      phone: row.phone,
      payer: row.payer,
      lastTest: testNames[0] ?? "",
      lastOrder: row.id,
      collection: row.collection as CollectionType,
      status: "Active",
    });
  }

  return Array.from(seen.values());
}
