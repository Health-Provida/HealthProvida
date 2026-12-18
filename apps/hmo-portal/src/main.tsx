import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { client } from "./data";
import { AuthGate } from "./Auth";
import "./style.css";

const Portal = lazy(() => import("./Portal"));
createRoot(document.getElementById("root")!).render(
  <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, "")}>
    {client ? (
      <AuthGate>
        <Suspense
          fallback={
            <div className="centre" role="status">
              Loading your workspace…
            </div>
          }
        >
          <Portal />
        </Suspense>
      </AuthGate>
    ) : (
      <main className="centre">
        <p role="alert">
          HMO sign-in is unavailable. Configure the shared Supabase environment
          and rebuild the portal.
        </p>
      </main>
    )}
  </BrowserRouter>,
);
