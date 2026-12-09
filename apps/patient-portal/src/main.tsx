import {QueryClient, QueryClientProvider} from "@tanstack/react-query";
import { PortalBoundary } from "./components/PortalBoundary";
import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from '@/App';
import '@/index.css';

const queryClient = new QueryClient({defaultOptions: { queries: { retry: 2, retryDelay: (attempt: number) => Math.min(1000 * 2 ** attempt, 8000) }, mutations: { retry: false } }});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <PortalBoundary><QueryClientProvider client={queryClient}><BrowserRouter>
      <App />
    </BrowserRouter></QueryClientProvider></PortalBoundary>
  </React.StrictMode>
);
