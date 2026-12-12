import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { fetchClinics } from '@/utils/supabaseQueries';

export interface ClinicsContextValue {
  clinics: any[];
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

const ClinicsContext = createContext<ClinicsContextValue | null>(null);

// Start the first directory request before home-page effects request images and statistics.
let initialDirectory: ReturnType<typeof fetchClinics> | undefined = fetchClinics();

export function ClinicsProvider({ children }: { children: React.ReactNode }) {
  const [clinics, setClinics] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const generation = useRef(0);
  const loadClinics = useCallback(async (background = false) => {
    const request = ++generation.current;
    if (!background) setLoading(true);
    setError(null);
    const pending = background ? fetchClinics() : initialDirectory ?? fetchClinics();
    const { data, error: fetchError } = await pending;
    if (pending === initialDirectory) initialDirectory = undefined;
    if (generation.current !== request) return;
    if (fetchError) {
      console.error('ClinicsContext: Failed to fetch clinics:', fetchError);
      setError(fetchError.message || 'Failed to load clinics');
      setClinics([]);
    } else {
      setClinics(data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadClinics();
  }, [loadClinics]);

  const refetch = useCallback(async () => {
    return loadClinics(true);
  }, [loadClinics]);

  return (
    <ClinicsContext.Provider value={{ clinics, loading, error, refetch }}>
      {children}
    </ClinicsContext.Provider>
  );
}

export function useClinics(): ClinicsContextValue {
  const context = useContext(ClinicsContext);
  if (!context) {
    throw new Error('useClinics must be used within a ClinicsProvider');
  }
  return context;
}

export default ClinicsContext;
