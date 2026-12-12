import { expect, test } from 'vitest';
import { fetchClinics } from '../supabaseQueries';
import { supabase } from '../supabase';
import { directoryResults, facetsFor } from '../directorySearch';
import { localOrigins } from '../searchLocation';
import { searchProviders } from '../searchEngine';

test.runIf(process.env.CHECK_HOSTED_SEARCH === 'true')('hosted search eligibility and organic order', async () => {
  const { data: rows, error } = await fetchClinics();
  expect(error).toBeNull();
  const config = await supabase.from('patient_search_config').select('filters').eq('version', 1).single();
  expect(config.error).toBeNull();
  const facets = facetsFor(rows, config.data.filters);
  const origin = localOrigins('Jabi Lake Mall', rows)[0];
  const now = Date.now();
  const rank = (clinics, query = '', filters = '') => directoryResults(
    searchProviders(clinics, query).results, query, origin, new URLSearchParams(filters), facets, now,
  );
  const original = rank(rows);
  expect(original.length).toBeGreaterThan(0);
  const paid = rows.map((row, i) => ({ ...row, payment: i * 1000, subscription: 'premium', sponsored: i % 2 === 0 }));
  expect(rank(paid.reverse()).map(c => [c.id, c._searchScore])).toEqual(original.map(c => [c.id, c._searchScore]));
  expect(rank(rows, 'pregnancy scan', 'home=yes')).toHaveLength(0);
  expect(rank(rows, 'pregnancy scan', 'gender=Female&price=mid&language=Hausa')).toHaveLength(1);
  expect(rank(rows, 'blood test', 'home=yes&price=low')).toHaveLength(1);
  expect(rank(rows, 'tooth pain', 'gender=Female&language=Hausa')[0].practitioner_name).toBe('Bethel Dental Clinic');
  console.log('Verified hosted ordering across', original.length, 'providers');
}, 30000);
