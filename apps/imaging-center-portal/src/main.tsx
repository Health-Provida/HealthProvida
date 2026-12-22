import { PortalBoundary } from "./components/PortalBoundary";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import App from "./App";
import "./styles.css";

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, gcTime: 0 } } });
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
      <QueryClientProvider client={client}>
        <PortalBoundary>
          <App />
        </PortalBoundary>
        <Toaster position="top-right" />
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker
    .register(import.meta.env.BASE_URL + "sw.js", { scope: import.meta.env.BASE_URL })
    .then((reg) => {
      const offer = () => {
        if (reg.waiting && navigator.serviceWorker.controller)
          toast.info("An update is available. Save your work first.", {
            duration: Infinity,
            action: {
              label: "Update",
              onClick: () => {
                navigator.serviceWorker.addEventListener(
                  "controllerchange",
                  () => window.location.reload(),
                  { once: true },
                );
                reg.waiting?.postMessage("activate");
              },
            },
          });
      };
      offer();
      reg.onupdatefound = () => reg.installing?.addEventListener("statechange", offer);
    })
    .catch(() => toast.error("Offline setup failed. Reload to retry."));
}
