import { useOutletContext } from "react-router-dom";
import type { Center, loadPortal, loadWorkflow } from "./api";
import type { DialogState, Section } from "./navigation";
import type { OrderStatus, AppointmentStatus } from "./types";
export type Data = Awaited<ReturnType<typeof loadPortal>> &
  Awaited<ReturnType<typeof loadWorkflow>>;
export type Workspace = Data & {
  center: Center;
  email: string;
  signOut: () => void;
  busy: boolean;
  run: (fn: () => PromiseLike<unknown>, success?: string) => Promise<boolean>;
  navigate: (next: Section) => void;
  onDialog: (dialog: DialogState) => void;
  search: string;
  setSearch: (search: string) => void;
  location: string;
  setLocation: (location: string) => void;
  locations: string[];
  onStatus: (id: string, status: AppointmentStatus, reason?: string) => void;
  advance: (id: string, status: OrderStatus) => void;
};
export function usePortal() {
  return useOutletContext<Workspace>();
}
