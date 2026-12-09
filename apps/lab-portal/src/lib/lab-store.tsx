import { createContext, useContext, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "./supabase";
import * as svc from "./supabase-services";
import type { ActivityItem, CatalogTest, OrderStatus, Patient, SampleStatus } from "./lab-data";

function useLabStore(labId: string, userId: string) {
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const query = useQuery({
    queryKey: ["lab-workspace", labId, userId],
    queryFn: async () => {
      const [orders, samples, results, tests, notices] = await Promise.all([
        svc.getOrders(labId),
        svc.getSamples(labId),
        svc.getResults(labId),
        svc.getTests(labId),
        supabase!
          .from("lab_notifications")
          .select("*")
          .eq("user_id", userId)
          .eq("lab_id", labId)
          .order("created_at", { ascending: false })
          .throwOnError(),
      ]);
      const patients = new Map<string, Patient>();
      for (const order of orders) {
        if (!patients.has(order.patientId))
          patients.set(order.patientId, {
            id: order.patientId,
            name: order.patientName,
            age: order.age,
            phone: order.phone,
            gender: order.gender,
            payer: order.payer,
            lastTest: order.tests.map((t) => t.name).join(", "),
            lastOrder: order.id,
            collection: order.collection,
            status: "Active",
          });
      }
      const notifications = notices.data.map((n) => ({
        id: String(n.id),
        title: String(n.title),
        body: String(n.body),
        time: String(n.created_at),
        type: String(n.type),
        read: Boolean(n.is_read),
      }));
      return {
        orders,
        samples,
        results,
        tests,
        patients: Array.from(patients.values()),
        notifications,
      };
    },
  });
  const refresh = async () => {
    return (await query.refetch({ throwOnError: true })).data!;
  };
  async function markRead(id?: string) {
    let update = supabase!
      .from("lab_notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("lab_id", labId);
    if (id) update = update.eq("id", id);
    await update.throwOnError();
    await refresh();
  }
  return {
    orders: query.data?.orders ?? [],
    samples: query.data?.samples ?? [],
    results: query.data?.results ?? [],
    tests: query.data?.tests ?? [],
    patients: query.data?.patients ?? [],
    notifications: query.data?.notifications ?? [],
    activity,
    refresh,
    loading: query.isLoading,
    error: query.error,
    pushActivity: (item: Omit<ActivityItem, "id">) =>
      setActivity((prev) => [{ ...item, id: crypto.randomUUID() }, ...prev].slice(0, 8)),
    setOrderStatus: async (id: string, status: OrderStatus) => {
      await svc.updateOrderStatus(id, status);
      await refresh();
    },
    setSampleStatus: async (id: string, status: SampleStatus) => {
      await svc.updateSampleStatus(id, status);
      await refresh();
    },
    upsertTest: async (test: CatalogTest) => {
      await svc.upsertTest(labId, test);
      await refresh();
    },
    markRead,
    markAllRead: () => markRead(),
  };
}
const LabContext = createContext<ReturnType<typeof useLabStore> | null>(null);
export function LabProvider({ children }: { children: ReactNode }) {
  const { labId, user } = useAuth();
  const store = useLabStore(labId!, user!.id);
  if (store.loading) return <p className="p-8">Loading laboratory records…</p>;
  if (store.error)
    return (
      <p role="alert" className="p-8">
        Unable to load laboratory records.{" "}
        <button onClick={() => void store.refresh().catch(() => {})}>Retry</button>
      </p>
    );
  return <LabContext.Provider value={store}>{children}</LabContext.Provider>;
}
export function useLab() {
  const store = useContext(LabContext);
  if (!store) throw new Error("Lab provider required");
  return store;
}
