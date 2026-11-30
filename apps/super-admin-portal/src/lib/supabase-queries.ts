/**
 * Supabase query functions for the Super Admin Portal.
 *
 * Each function gracefully handles a missing Supabase client (returns empty
 * arrays / null) so the portal can still render with mock data during local
 * development without credentials.
 */

import { supabase } from "./supabase";
import type {
  Provider,
  Tariff,
  Encounter,
  Transaction,
  HmoAccount,
  Campaign,
  AdminAction,
  AdminUser,
  SeriesPoint,
} from "./types";

export interface DashboardStats {
  id: number;
  total_providers: number;
  active_providers: number;
  pending_verification: number;
  total_bookings_today: number;
  total_encounters_today: number;
  platform_revenue_mtd: number;
  avg_hmo_latency_mins: number;
  updated_at: string;
}

// ---------------------------------------------------------------------------
// Row mappers (snake_case DB rows -> camelCase domain models)
// ---------------------------------------------------------------------------

type DbRow = Record<string, unknown>;

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : value != null ? String(value) : fallback;
}

function asOptionalString(value: unknown): string | undefined {
  if (typeof value === "string" && value.length > 0) return value;
  return undefined;
}

function asNumber(value: unknown, fallback = 0): number {
  if (typeof value === "number" && !Number.isNaN(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function mapProvider(row: DbRow): Provider {
  return {
    id: asString(row.id),
    name: asString(row.name),
    type: asString(row.type, "General Hospital") as Provider["type"],
    city: asString(row.city),
    state: asString(row.state),
    region: asString(row.region, "South-West") as Provider["region"],
    address: asString(row.address),
    phone: asString(row.phone),
    email: asString(row.email),
    specialties: asArray<string>(row.specialties),
    status: asString(row.status, "Pending") as Provider["status"],
    verification: asString(row.verification, "Submitted") as Provider["verification"],
    visibility: asString(row.visibility, "Public") as Provider["visibility"],
    hmoNetworks: asNumber(row.hmo_networks ?? row.hmoNetworks),
    dateAdded: asString(row.date_added ?? row.dateAdded),
    submittedAt: asString(row.submitted_at ?? row.submittedAt),
    activeBookings: asNumber(row.active_bookings ?? row.activeBookings),
    completedEncounters: asNumber(row.completed_encounters ?? row.completedEncounters),
    averageRating: asNumber(row.average_rating ?? row.averageRating),
    reviewCount: asNumber(row.review_count ?? row.reviewCount),
    popularityScore: asNumber(row.popularity_score ?? row.popularityScore),
    photos: asArray<Provider["photos"][number]>(row.photos),
    hmoMatches: asArray<Provider["hmoMatches"][number]>(row.hmo_matches ?? row.hmoMatches),
    reviews: asArray<Provider["reviews"][number]>(row.reviews),
    auditScore: asNumber(row.audit_score ?? row.auditScore),
    lastAuditedAt: asString(row.last_audited_at ?? row.lastAuditedAt),
    rejectionReason: asOptionalString(row.rejection_reason ?? row.rejectionReason),
    adminComments: asOptionalString(row.admin_comments ?? row.adminComments),
  };
}

function mapTariff(row: DbRow): Tariff {
  return {
    id: asString(row.id),
    service: asString(row.service),
    code: asString(row.code),
    category: asString(row.category, "Consultation") as Tariff["category"],
    region: asString(row.region, "South-West") as Tariff["region"],
    state: asString(row.state),
    benchmark: asNumber(row.benchmark),
    min: asNumber(row.min),
    max: asNumber(row.max),
    status: asString(row.status, "Draft") as Tariff["status"],
    effectiveDate: asString(row.effective_date ?? row.effectiveDate),
    updatedAt: asString(row.updated_at ?? row.updatedAt),
    updatedBy: asString(row.updated_by ?? row.updatedBy),
    providersUsing: asNumber(row.providers_using ?? row.providersUsing),
    history: asArray<Tariff["history"][number]>(row.history),
  };
}

function mapEncounter(row: DbRow): Encounter {
  return {
    id: asString(row.id),
    hospital: asString(row.hospital),
    patientRef: asString(row.patient_ref ?? row.patientRef),
    type: asString(row.type),
    payer: asString(row.payer, "DIRECT PAY") as Encounter["payer"],
    hmo: asOptionalString(row.hmo),
    checkInTime: asString(row.check_in_time ?? row.checkInTime),
    waitMinutes: asNumber(row.wait_minutes ?? row.waitMinutes),
    status: asString(row.status, "Waiting") as Encounter["status"],
  };
}

function mapHmoAccount(row: DbRow): HmoAccount {
  return {
    id: asString(row.id),
    name: asString(row.name),
    members: asNumber(row.members),
    networkProviders: asNumber(row.network_providers ?? row.networkProviders),
    plan: asString(row.plan, "FREE") as HmoAccount["plan"],
    status: asString(row.status, "Active") as HmoAccount["status"],
    monthlyRevenue: asNumber(row.monthly_revenue ?? row.monthlyRevenue),
    renewalDate: asString(row.renewal_date ?? row.renewalDate),
    contact: asString(row.contact),
    authorizationLatencyMins: asNumber(
      row.authorization_latency_mins ?? row.authorizationLatencyMins,
    ),
  };
}

function mapTransaction(row: DbRow): Transaction {
  return {
    id: asString(row.id),
    reference: asString(row.reference),
    counterparty: asString(row.counterparty),
    channel: asString(row.channel, "Consultation Commission") as Transaction["channel"],
    gross: asNumber(row.gross),
    platformRevenue: asNumber(row.platform_revenue ?? row.platformRevenue),
    status: asString(row.status, "Pending") as Transaction["status"],
    date: asString(row.date),
    method: asString(row.method, "Card") as Transaction["method"],
  };
}

function mapCampaign(row: DbRow): Campaign {
  return {
    id: asString(row.id),
    providerId: asString(row.provider_id ?? row.providerId),
    provider: asString(row.provider),
    specialty: asString(row.specialty),
    location: asString(row.location),
    campaign: asString(row.campaign),
    placement: asString(row.placement, "Featured Top Placement") as Campaign["placement"],
    model: asString(row.model, "CPC") as Campaign["model"],
    budget: asNumber(row.budget),
    bid: asNumber(row.bid),
    reservePrice: asNumber(row.reserve_price ?? row.reservePrice),
    impressions: asNumber(row.impressions),
    clicks: asNumber(row.clicks),
    startDate: asString(row.start_date ?? row.startDate),
    endDate: asString(row.end_date ?? row.endDate),
    status: asString(row.status, "Pending") as Campaign["status"],
  };
}

function mapAdminUser(row: DbRow): AdminUser {
  return {
    id: asString(row.id),
    name: asString(row.name),
    email: asString(row.email),
    role: asString(row.role, "Governance Analyst") as AdminUser["role"],
    status: asString(row.status, "Invited") as AdminUser["status"],
    lastActive: asString(row.last_active ?? row.lastActive),
  };
}

function mapAdminAction(row: DbRow): AdminAction {
  return {
    id: asString(row.id),
    timestamp: asString(row.logged_at ?? row.timestamp ?? row.created_at),
    admin: asString(row.admin),
    action: asString(row.action),
    entity: asString(row.entity),
    entityId: asString(row.entity_id ?? row.entityId),
    previousStatus: asString(row.previous_status ?? row.previousStatus),
    newStatus: asString(row.new_status ?? row.newStatus),
    device: asString(row.device),
    details: asString(row.details),
  };
}

// ---------------------------------------------------------------------------
// Providers
// ---------------------------------------------------------------------------

export async function fetchProviders(): Promise<Provider[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("admin_providers")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) {
    console.error("fetchProviders:", error.message);
    return [];
  }
  return ((data ?? []) as DbRow[]).map(mapProvider);
}

export async function fetchPendingProviders(): Promise<Provider[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("admin_providers")
    .select("*")
    .in("verification", ["Submitted", "Under Review", "Changes Required"])
    .order("submitted_at", { ascending: true });
  if (error) {
    console.error("fetchPendingProviders:", error.message);
    return [];
  }
  return ((data ?? []) as DbRow[]).map(mapProvider);
}

export async function fetchProviderById(id: string): Promise<Provider | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("admin_providers")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) {
    console.error("fetchProviderById:", error.message);
    return null;
  }
  return data ? mapProvider(data as DbRow) : null;
}

export async function updateProviderVerification(
  id: string,
  verification: string,
  adminComment?: string,
): Promise<Provider | null> {
  if (!supabase) return null;
  const payload: Record<string, unknown> = {
    verification,
    updated_at: new Date().toISOString(),
  };
  if (adminComment !== undefined) {
    payload.admin_comments = adminComment;
    if (verification === "Rejected" && adminComment) {
      payload.rejection_reason = adminComment;
    }
  }
  const { data, error } = await supabase
    .from("admin_providers")
    .update(payload)
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) {
    console.error("updateProviderVerification:", error.message);
    throw new Error(error.message);
  }
  return data ? mapProvider(data as DbRow) : null;
}

export async function updateProviderStatus(id: string, status: string): Promise<Provider | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("admin_providers")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) {
    console.error("updateProviderStatus:", error.message);
    throw new Error(error.message);
  }
  return data ? mapProvider(data as DbRow) : null;
}

export async function updateProviderVisibility(
  id: string,
  visibility: string,
): Promise<Provider | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("admin_providers")
    .update({ visibility, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .maybeSingle();
  if (error) {
    console.error("updateProviderVisibility:", error.message);
    throw new Error(error.message);
  }
  return data ? mapProvider(data as DbRow) : null;
}

// ---------------------------------------------------------------------------
// Tariffs
// ---------------------------------------------------------------------------

export async function fetchTariffs(): Promise<Tariff[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("admin_tariffs")
    .select("*")
    .order("updated_at", { ascending: false });
  if (error) {
    console.error("fetchTariffs:", error.message);
    return [];
  }
  return ((data ?? []) as DbRow[]).map(mapTariff);
}

export async function upsertTariff(tariff: Partial<Tariff>): Promise<Tariff | null> {
  if (!supabase) return null;
  const payload: Record<string, unknown> = {
    ...(tariff.id ? { id: tariff.id } : {}),
    service: tariff.service,
    code: tariff.code,
    category: tariff.category ?? "Consultation",
    region: tariff.region ?? "South-West",
    state: tariff.state ?? "Lagos",
    benchmark: tariff.benchmark ?? 0,
    min: tariff.min ?? 0,
    max: tariff.max ?? 0,
    status: tariff.status ?? "Draft",
    effective_date: tariff.effectiveDate ?? new Date().toISOString().slice(0, 10),
    updated_at: new Date().toISOString(),
    updated_by: tariff.updatedBy ?? "",
    providers_using: tariff.providersUsing ?? 0,
  };
  const { data, error } = await supabase
    .from("admin_tariffs")
    .upsert(payload, { onConflict: "id" })
    .select()
    .single();
  if (error) {
    console.error("upsertTariff:", error.message);
    throw new Error(error.message);
  }
  return data ? mapTariff(data as DbRow) : null;
}

// ---------------------------------------------------------------------------
// Encounters
// ---------------------------------------------------------------------------

export async function fetchEncounters(): Promise<Encounter[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("admin_encounters")
    .select("*")
    .order("check_in_time", { ascending: false });
  if (error) {
    console.error("fetchEncounters:", error.message);
    return [];
  }
  return ((data ?? []) as DbRow[]).map(mapEncounter);
}

// ---------------------------------------------------------------------------
// HMO Accounts
// ---------------------------------------------------------------------------

export async function fetchHmoAccounts(): Promise<HmoAccount[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("admin_hmo_accounts")
    .select("*")
    .order("name");
  if (error) {
    console.error("fetchHmoAccounts:", error.message);
    return [];
  }
  return ((data ?? []) as DbRow[]).map(mapHmoAccount);
}

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------

export async function fetchTransactions(): Promise<Transaction[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("admin_transactions")
    .select("*")
    .order("date", { ascending: false });
  if (error) {
    console.error("fetchTransactions:", error.message);
    return [];
  }
  return ((data ?? []) as DbRow[]).map(mapTransaction);
}

// ---------------------------------------------------------------------------
// Campaigns
// ---------------------------------------------------------------------------

export async function fetchCampaigns(): Promise<Campaign[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("admin_campaigns")
    .select("*")
    .order("start_date", { ascending: false });
  if (error) {
    console.error("fetchCampaigns:", error.message);
    return [];
  }
  return ((data ?? []) as DbRow[]).map(mapCampaign);
}

// ---------------------------------------------------------------------------
// Admin Users
// ---------------------------------------------------------------------------

export async function fetchAdminUsers(): Promise<AdminUser[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("admin_users")
    .select("*")
    .order("name");
  if (error) {
    console.error("fetchAdminUsers:", error.message);
    return [];
  }
  return ((data ?? []) as DbRow[]).map(mapAdminUser);
}

// ---------------------------------------------------------------------------
// Admin Audit Log
// ---------------------------------------------------------------------------

export async function fetchAdminActions(): Promise<AdminAction[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("admin_audit_log")
    .select("*")
    .order("logged_at", { ascending: false })
    .limit(100);
  if (error) {
    console.error("fetchAdminActions:", error.message);
    return [];
  }
  return ((data ?? []) as DbRow[]).map(mapAdminAction);
}

export async function insertAdminAction(
  action: Omit<AdminAction, "id">,
): Promise<AdminAction | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("admin_audit_log")
    .insert({
      logged_at: action.timestamp || new Date().toISOString(),
      admin: action.admin,
      action: action.action,
      entity: action.entity,
      entity_id: action.entityId,
      previous_status: action.previousStatus,
      new_status: action.newStatus,
      device: action.device,
      details: action.details,
    })
    .select()
    .single();
  if (error) {
    console.error("insertAdminAction:", error.message);
    throw new Error(error.message);
  }
  return data ? mapAdminAction(data as DbRow) : null;
}

// ---------------------------------------------------------------------------
// Dashboard KPIs & Series
// ---------------------------------------------------------------------------

export async function fetchDashboardStats(): Promise<DashboardStats | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("admin_dashboard_stats")
    .select("*")
    .maybeSingle();
  if (error) {
    console.error("fetchDashboardStats:", error.message);
    return null;
  }
  return data as DashboardStats | null;
}

export async function fetchBookingsSeries(): Promise<SeriesPoint[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("admin_encounters")
    .select("check_in_time, status")
    .order("check_in_time", { ascending: true });
  if (error || !data || data.length === 0) {
    if (error) console.error("fetchBookingsSeries:", error.message);
    return [];
  }

  const buckets = new Map<string, { bookings: number; encounters: number }>();
  for (const row of data) {
    const dt = new Date(asString(row.check_in_time));
    if (Number.isNaN(dt.getTime())) continue;
    const label = dt.toLocaleDateString("en-NG", { month: "short" });
    const entry = buckets.get(label) ?? { bookings: 0, encounters: 0 };
    entry.bookings += 1;
    if (row.status === "Completed") {
      entry.encounters += 1;
    }
    buckets.set(label, entry);
  }

  return Array.from(buckets.entries()).map(([label, counts]) => ({
    label,
    bookings: counts.bookings,
    encounters: counts.encounters,
  }));
}

export async function fetchLatencySeries(): Promise<SeriesPoint[]> {
  if (!supabase) return [];
  const { data, error } = await supabase
    .from("admin_hmo_accounts")
    .select("name, authorization_latency_mins")
    .gt("authorization_latency_mins", 0)
    .order("name");
  if (error || !data || data.length === 0) {
    if (error) console.error("fetchLatencySeries:", error.message);
    return [];
  }

  return data.map((row) => ({
    label: asString(row.name).replace(/\s+(HMO|Health.*)$/i, ""),
    minutes: asNumber(row.authorization_latency_mins),
  }));
}


// ---------------------------------------------------------------------------
// HMO Management CRUD (Task 3.9)
// ---------------------------------------------------------------------------

export type ManagedHmoStatus = "Active" | "Inactive" | "Trial" | "Past Due" | "Churned";

export interface HmoAccountInput {
  name: string;
  members: number;
  networkProviders: number;
  plan: string;
  status: string;
  monthlyRevenue: number;
  renewalDate: string;
  contact: string;
  authorizationLatencyMins: number;
}

export interface HmoClinicAcceptance {
  id: string;
  name: string;
  city?: string;
  state?: string;
  type?: string;
  address?: string;
  status?: string;
  verification?: string;
  plans: string[];
  matchStatus: string;
}

export async function createHmoAccount(
  input: HmoAccountInput,
): Promise<HmoAccount | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("admin_hmo_accounts")
    .insert({
      name: input.name,
      members: input.members,
      network_providers: input.networkProviders,
      plan: input.plan,
      status: input.status,
      monthly_revenue: input.monthlyRevenue,
      renewal_date: input.renewalDate,
      contact: input.contact,
      authorization_latency_mins: input.authorizationLatencyMins,
    })
    .select()
    .single();
  if (error) {
    console.error("createHmoAccount:", error.message);
    throw new Error(error.message);
  }
  return data ? mapHmoAccount(data as DbRow) : null;
}

export async function updateHmoAccount(
  id: string,
  input: Partial<HmoAccountInput>,
): Promise<HmoAccount | null> {
  if (!supabase) return null;
  const payload: Record<string, unknown> = {};
  if (input.name !== undefined) payload.name = input.name;
  if (input.members !== undefined) payload.members = input.members;
  if (input.networkProviders !== undefined) payload.network_providers = input.networkProviders;
  if (input.plan !== undefined) payload.plan = input.plan;
  if (input.status !== undefined) payload.status = input.status;
  if (input.monthlyRevenue !== undefined) payload.monthly_revenue = input.monthlyRevenue;
  if (input.renewalDate !== undefined) payload.renewal_date = input.renewalDate;
  if (input.contact !== undefined) payload.contact = input.contact;
  if (input.authorizationLatencyMins !== undefined)
    payload.authorization_latency_mins = input.authorizationLatencyMins;

  const { data, error } = await supabase
    .from("admin_hmo_accounts")
    .update(payload)
    .eq("id", id)
    .select()
    .single();
  if (error) {
    console.error("updateHmoAccount:", error.message);
    throw new Error(error.message);
  }
  return data ? mapHmoAccount(data as DbRow) : null;
}

export async function deleteHmoAccount(id: string): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.from("admin_hmo_accounts").delete().eq("id", id);
  if (error) {
    console.error("deleteHmoAccount:", error.message);
    throw new Error(error.message);
  }
}

export async function fetchHmoClinics(
  hmoId: string,
  hmoName: string,
): Promise<HmoClinicAcceptance[]> {
  if (!supabase) return [];
  // Try to find clinics that accept this HMO from the clinics table
  const { data, error } = await supabase
    .from("clinics")
    .select("id, name, city, state, type, address, status, verification_status, supported_hmos")
    .order("name");
  if (error) {
    console.error("fetchHmoClinics:", error.message);
    return [];
  }
  if (!data) return [];

  const targetName = hmoName.toLowerCase();
  return (data as DbRow[])
    .filter((row) => {
      const hmos = row.supported_hmos;
      if (!Array.isArray(hmos)) return false;
      return hmos.some(
        (h: any) =>
          (typeof h === "string" && h.toLowerCase() === targetName) ||
          (typeof h === "object" && h?.id === hmoId),
      );
    })
    .map((row) => ({
      id: asString(row.id),
      name: asString(row.name),
      city: asString(row.city),
      state: asString(row.state),
      type: asString(row.type),
      address: asString(row.address),
      status: asString(row.status),
      verification: asString(row.verification_status),
      plans: [],
      matchStatus: "Matched",
    }));
}
