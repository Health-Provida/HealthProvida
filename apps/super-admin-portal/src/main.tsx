import { PortalBoundary } from "./components/PortalBoundary";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { toast } from "sonner";
import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
import { AuthProvider } from "@/context/AuthContext";
import App from "./App";
import "./styles.css";

const queryClient = new QueryClient({defaultOptions: { queries: { retry: 2, retryDelay: (attempt: number) => Math.min(1000 * 2 ** attempt, 8000) }, mutations: { retry: false } },queryCache:new QueryCache({onError: error => toast.error(error.message || "Unable to load records")})});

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
