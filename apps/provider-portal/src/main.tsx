import { PortalBoundary } from "./components/PortalBoundary";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/context/AuthContext";
import { Toaster } from "@/components/ui/sonner";
import App from "./App";
import "./styles.css";

const queryClient = new QueryClient({defaultOptions: { queries: { retry: 2, retryDelay: (attempt: number) => Math.min(1000 * 2 ** attempt, 8000) }, mutations: { retry: false } }});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PortalBoundary><QueryClientProvider client={queryClient}>
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
        <AuthProvider>
          <App />
          <Toaster position="top-right" richColors />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider></PortalBoundary>
  </StrictMode>,
);
