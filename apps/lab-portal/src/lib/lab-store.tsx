import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  seedActivity,
  seedNotifications,
  seedOrders,
  seedPatients,
  seedResults,
  seedSamples,
  seedTests,
  type ActivityItem,
  type CatalogTest,
  type LabResult,
  type Notification,
  type Order,
  type OrderStatus,
  type Patient,
  type ResultStatus,
  type Sample,
  type SampleStatus,
} from "./lab-data";
import { supabase } from "./supabase";
import * as svc from "./supabase-services";

interface LabStore {
  orders: Order[];
  samples: Sample[];
  results: LabResult[];
  tests: CatalogTest[];
  patients: Patient[];
  notifications: Notification[];
  activity: ActivityItem[];
  setOrderStatus: (id: string, status: OrderStatus) => void;
  setSampleStatus: (id: string, status: SampleStatus) => void;
  updateResult: (id: string, patch: Partial<LabResult>) => void;
  setResultStatus: (id: string, status: ResultStatus) => void;
  upsertTest: (test: CatalogTest) => void;
  toggleTest: (id: string) => void;
  markRead: (id: string) => void;
  markAllRead: () => void;
  pushActivity: (item: Omit<ActivityItem, "id">) => void;
}

const LabContext = createContext<LabStore | null>(null);

interface LabProviderProps {
  children: ReactNode;
  /** Lab ID override — defaults to the authenticated user's lab via Supabase auth. */
  labId?: string;
}

export function LabProvider({ children, labId: labIdProp }: LabProviderProps) {
  const [orders, setOrders] = useState<Order[]>(seedOrders);
  const [samples, setSamples] = useState<Sample[]>(seedSamples);
  const [results, setResults] = useState<LabResult[]>(seedResults);
  const [tests, setTests] = useState<CatalogTest[]>(seedTests);
  const [patients, setPatients] = useState<Patient[]>(seedPatients);
  const [notifications, setNotifications] =
    useState<Notification[]>(seedNotifications);
  const [activity, setActivity] = useState<ActivityItem[]>(seedActivity);

  // Resolve the lab ID: prop → auth user id → undefined (stays on seed data)
  const [resolvedLabId, setResolvedLabId] = useState<string | undefined>(
    labIdProp,
  );

  useEffect(() => {
    if (labIdProp) {
      setResolvedLabId(labIdProp);
      return;
    }
    // Try to read the lab id from the authenticated user
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => {
      if (data?.user?.id) setResolvedLabId(data.user.id);
    });
  }, [labIdProp]);

  // ─── Fetch from Supabase on mount / when labId resolves ────
  useEffect(() => {
    if (!resolvedLabId || !supabase) return; // stay on seed data

    let cancelled = false;

    async function load() {
      const [o, s, r, t, p] = await Promise.all([
        svc.getOrders(resolvedLabId!),
        svc.getSamples(resolvedLabId!),
        svc.getResults(resolvedLabId!),
        svc.getTests(resolvedLabId!),
        svc.getPatients(resolvedLabId!),
      ]);

      if (cancelled) return;

      // Only replace seed data if Supabase actually returned rows
      if (o.length) setOrders(o);
      if (s.length) setSamples(s);
      if (r.length) setResults(r);
      if (t.length) setTests(t);
      if (p.length) setPatients(p);
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [resolvedLabId]);

  // ─── Mutation helpers (optimistic local + fire-and-forget Supabase) ──

  const setOrderStatus = useCallback(
    (id: string, status: OrderStatus) => {
      // Optimistic local update
      setOrders((prev) =>
        prev.map((o) => (o.id === id ? { ...o, status } : o)),
      );
      // Persist to Supabase
      svc.updateOrderStatus(id, status);
    },
    [],
  );

  const setSampleStatus = useCallback(
    (id: string, status: SampleStatus) => {
      setSamples((prev) =>
        prev.map((s) => (s.id === id ? { ...s, status } : s)),
      );
      svc.updateSampleStatus(id, status);
    },
    [],
  );

  const handleUpdateResult = useCallback(
    (id: string, patch: Partial<LabResult>) => {
      setResults((prev) =>
        prev.map((r) => (r.id === id ? { ...r, ...patch } : r)),
      );
      svc.updateResult(id, patch);
    },
    [],
  );

  const setResultStatus = useCallback(
    (id: string, status: ResultStatus) => {
      setResults((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status } : r)),
      );
      svc.updateResultStatus(id, status);
    },
    [],
  );

  const handleUpsertTest = useCallback(
    (test: CatalogTest) => {
      setTests((prev) =>
        prev.some((t) => t.id === test.id)
          ? prev.map((t) => (t.id === test.id ? test : t))
          : [...prev, test],
      );
      if (resolvedLabId) svc.upsertTest(resolvedLabId, test);
    },
    [resolvedLabId],
  );

  const toggleTest = useCallback(
    (id: string) => {
      setTests((prev) => {
        const target = prev.find((t) => t.id === id);
        if (target) svc.toggleTestActive(id, !target.active);
        return prev.map((t) =>
          t.id === id ? { ...t, active: !t.active } : t,
        );
      });
    },
    [],
  );

  const markRead = useCallback(
    (id: string) =>
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n)),
      ),
    [],
  );

  const markAllRead = useCallback(
    () =>
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true }))),
    [],
  );

  const pushActivity = useCallback(
    (item: Omit<ActivityItem, "id">) =>
      setActivity((prev) =>
        [{ id: `A-${Date.now()}`, ...item }, ...prev].slice(0, 8),
      ),
    [],
  );

  const value = useMemo<LabStore>(
    () => ({
      orders,
      samples,
      results,
      tests,
      patients,
      notifications,
      activity,
      setOrderStatus,
      setSampleStatus,
      updateResult: handleUpdateResult,
      setResultStatus,
      upsertTest: handleUpsertTest,
      toggleTest,
      markRead,
      markAllRead,
      pushActivity,
    }),
    [
      orders,
      samples,
      results,
      tests,
      patients,
      notifications,
      activity,
      setOrderStatus,
      setSampleStatus,
      handleUpdateResult,
      setResultStatus,
      handleUpsertTest,
      toggleTest,
      markRead,
      markAllRead,
      pushActivity,
    ],
  );

  return <LabContext.Provider value={value}>{children}</LabContext.Provider>;
}

export function useLab() {
  const ctx = useContext(LabContext);
  if (!ctx) throw new Error("useLab must be used inside LabProvider");
  return ctx;
}
