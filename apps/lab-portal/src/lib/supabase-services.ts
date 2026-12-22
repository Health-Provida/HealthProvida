import { rpc, type Team, type Visit } from "./lab-workflow";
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

// ─── Mapper functions (snake_case DB → camelCase TS) ─────────

/* eslint-disable @typescript-eslint/no-explicit-any */

function mapTestItem(row: any): { name: string; price: number } {
  return { name: row.test_name ?? row.name, price: row.price };
}

function mapOrder(row: any): Order {
  return {
    reference: row.order_number,
    visit: row.visit,
    acceptedAt: row.accepted_at,
    referral: row.referral,
    cancelReason: row.cancel_reason,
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
    specimen: row.specimen,
    collectedAt: row.collected_at,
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
    masterId: row.master_id,
    hpPrice: row.hp_price,
    homeCollection: row.home_collection,
    active: row.is_active,
  };
}

export async function workspace(labId: string, mark?: string) {
  const data = await rpc<{
    orders: any[];
    samples: any[];
    results: any[];
    tests: any[];
    notices: any[];
    requests: Visit[];
    team: Team[];
  }>("lab_workspace", { org_id: labId, mark: mark ?? null });
  return {
    orders: (data.orders ?? []).map(mapOrder),
    samples: (data.samples ?? []).map(mapSample),
    results: (data.results ?? []).map(mapResult),
    tests: (data.tests ?? []).map(mapTest),
    notices: data.notices ?? [],
    requests: data.requests ?? [],
    team: data.team ?? [],
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
export const saveResult = (result: LabResult) =>
  rpc("lab_draft", {
    result_key: result.id,
    report_summary: result.summary,
    interpretation: result.comment,
    analytes: result.rows,
    expected_version: result.updatedAt,
  });
