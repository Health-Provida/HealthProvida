import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useLab } from "./lab-store";
import { useAuth } from "@/context/AuthContext";
import { type Hours, rpc, message } from "./lab-workflow";
export type Calendar = {
  branch: number;
  method: string;
  mode: string;
  paused: boolean;
  hours: Hours;
  capacity: number;
  notice: number;
  buffer: number;
  areas: string[];
  fee: number;
  blackouts: string[];
  confirmed_at: string;
};
export type Offer = {
  branch: number;
  method: string;
  test: number;
  price: number;
  price_type: string;
  duration: number;
  turnaround: number;
  margin: number;
  agreement: string;
  active: boolean;
  priced_at: string;
};
export type Finance = {
  reference: string;
  total: number;
  margin: number;
  fee: number;
  payment: string;
  expected: string;
  paid: number | null;
  gateway: string;
  attendance: string;
  date: string;
  status: string;
};
export type Review = {
  visit: string;
  ratings: Record<string, number>;
  comment: string;
  reply: string;
  reported: boolean;
};
type Summary = {
  profile: {
    registration_number: string;
    name: string;
    email: string;
    phone: string;
    digest_time: string;
    expires_at: string;
    about: string;
  };
  master: {
    id: number;
    name: string;
    category: string;
    synonyms: string[];
    sample: string;
    preparation: string;
  }[];
  offers: Offer[] | null;
  calendar: Calendar[] | null;
  finance: Finance[] | null;
  reviews: Review[] | null;
  letters: { plan: string; price: number; signer: string; signed_at: string }[] | null;
  bank?: { last: string; bank: string; available: string };
  promotions:
    | {
        id: string;
        price: number;
        starts: string;
        ends: string;
        impressions: number;
        clicks: number;
      }[]
    | null;
};
export function useManagement() {
  const { labId, owner, user } = useAuth();
  const { refresh } = useLab();
  const query = useQuery({
    queryKey: ["lab-management", labId, user?.id],
    enabled: owner,
    gcTime: 0,
    queryFn: () => rpc<Summary>("lab_manage", { org_id: labId, action: "summary" }),
  });
  async function save(action: string, payload: Record<string, unknown>) {
    try {
      await rpc("lab_manage", { org_id: labId, action, payload });
      await Promise.all([query.refetch(), refresh()]);
      toast.success("Changes saved");
      return true;
    } catch (e) {
      toast.error(message(e));
      return false;
    }
  }
  return {
    data: query.data,
    save,
    reload: query.refetch,
    loading: query.isLoading,
    error: query.error,
  };
}
export const fields = (form: HTMLFormElement) =>
  Object.fromEntries(new FormData(form)) as Record<string, string>;
