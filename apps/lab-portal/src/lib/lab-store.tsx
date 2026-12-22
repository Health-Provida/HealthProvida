import { createContext, useContext, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { rpc, message, wat } from "./lab-workflow";
import { toast } from "sonner";
import * as svc from "./supabase-services";
import type { ActivityItem, CatalogTest, OrderStatus, Patient, SampleStatus } from "./lab-data";

function useLabStore(labId: string, userId: string) {
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const query = useQuery({
    queryKey: ["lab-workspace", labId, userId],
    refetchInterval: 8000,
    gcTime: 0,
    refetchOnReconnect: "always",
    queryFn: async () => {
      const { orders, samples, results, tests, notices, team, requests } =
        await svc.workspace(labId);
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
      const notifications = notices.map((n) => ({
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
        team,
        requests,
      };
    },
  });
  const refresh = async () => {
    return (await query.refetch({ throwOnError: true })).data!;
  };
  async function markRead(id?: string) {
    try {
      await svc.workspace(labId, id ?? "all");
      await refresh();
    } catch (e) {
      toast.error(message(e));
    }
  }
  return {
    orders: query.data?.orders ?? [],
    samples: query.data?.samples ?? [],
    results: query.data?.results ?? [],
    tests: query.data?.tests ?? [],
    patients: query.data?.patients ?? [],
    notifications: query.data?.notifications ?? [],
    requests: query.data?.requests ?? [],
    team: query.data?.team ?? [],
    activity: activity.length
      ? activity
      : (query.data?.notifications ?? [])
          .slice(0, 6)
          .map((n) => ({ id: n.id, title: n.title, meta: wat(n.time), type: n.type })),
    refresh,
    loading: query.isLoading,
    error: query.error,
    pushActivity: (item: Omit<ActivityItem, "id">) =>
      setActivity((prev) => [{ ...item, id: crypto.randomUUID() }, ...prev].slice(0, 8)),
    transition: async (
      order: import("./lab-data").Order,
      action: string,
      details: Record<string, unknown> = {},
    ) => {
      try {
        await rpc("lab_transition", { oid: order.id, expected: order.status, action, details });
        await refresh();
        toast.success("Order updated");
        return true;
      } catch (e) {
        toast.error(message(e));
        return false;
      }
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
