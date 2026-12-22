import { PortalBoundary } from "./components/PortalBoundary";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/context/AuthContext";
import { Toaster } from "@/components/ui/sonner";
import App from "./App";
import "./styles.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 2, retryDelay: (attempt: number) => Math.min(1000 * 2 ** attempt, 8000) },
    mutations: { retry: false },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PortalBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <App />
            <Toaster position="top-right" />
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </PortalBoundary>
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator)
  void navigator.serviceWorker.register("/lab/sw.js", { scope: "/lab/" }).catch(() => {});
const online = () => {
  document.getElementById("lab-connection")?.remove();
  if (!navigator.onLine) {
    const bar = document.createElement("p");
    bar.id = "lab-connection";
    bar.setAttribute("role", "status");
    bar.className = "fixed inset-x-0 bottom-0 z-50 bg-primary text-center text-white p-3";
    bar.textContent = "You’re offline. Reconnect to save changes or open records.";
    document.body.append(bar);
  }
};
online();
window.addEventListener("online", online);
window.addEventListener("offline", online);
