import { describe, it, expect } from 'vitest';
import { defaultFilters, facetsFor, directoryResults, organicScore, isOpen } from '../directorySearch';
import { searchProviders } from '../searchEngine';
import { localOrigins } from '../searchLocation';
import fixtures from '../../constants/dummySearchOfferings.json';

const clinics = fixtures.map((c, i) => ({
  id: i + 1,
  practitioner_name: c.clinic,
  offerings: c.offerings,
  address: ['Wuse II', 'Jabi', 'Life Camp'][i],
  supportedHMOs: ['A', 'B'],
  practitioner_category: 'Hospital',
  latitude: 9.05 + i / 100,
  longitude: 7.45,
  searchSlots: [],
  operatingHours: [],
  is_verified: true,
}));
const now = Date.parse('2026-12-12T08:00:00+01:00');
const facets = facetsFor(clinics, defaultFilters);
function results(raw: string, q = '', data: any[] = clinics) {
  return directoryResults(
    searchProviders(data, q).results,
    q,
    null,
    new URLSearchParams(raw),
    facets,
    now,
  );
}
describe('directory eligibility and organic ordering', () => {
  it('matches one offering for all practitioner and service constraints', () => {
    expect(results('gender=Female&language=Hausa&price=mid', 'pregnancy scan')).toHaveLength(1);
    expect(results('gender=Male&price=low', 'pregnancy scan')).toHaveLength(0);
    expect(results('home=yes&price=low', 'blood test')).toHaveLength(1);
    expect(results('hmo=A&hmo=B&type=Hospital')).toHaveLength(3);
  });
  it('omits disabled configuration and honours changed price bands', () => {
    const config = facetsFor(clinics, [
      { key: 'gender', label: 'Gender', enabled: false },
      { key: 'price', label: 'Fee', options: [{ value: 'sample', label: 'Test fee', max: 5000 }] },
    ]);
    expect(config.map((f) => f.key)).toEqual(['price']);
    expect(
      directoryResults(
        searchProviders(clinics, '').results,
        '',
        null,
        new URLSearchParams('price=sample'),
        config,
        now,
      ).map((c) => c.id),
    ).toEqual([2]);
  });
  it('resolves overnight opening hours and exclusive close', () => {
    const hours = [{ day: 'Friday', is_open: true, open_time: '22:00', close_time: '08:00' }];
    expect(isOpen(hours, now - 60000)).toBe(true);
    expect(isOpen(hours, now)).toBe(false);
  });
  it('keeps unknown coordinates last and excludes them from a radius', () => {
    const origin = localOrigins('Jabi Lake Mall', [])[0];
    const rows = searchProviders([...clinics, { ...clinics[0], id: 9, latitude: null }], '').results;
    for (const sort of ['distance-asc', 'distance-desc']) {
      const params = new URLSearchParams({ sort });
      expect(directoryResults(rows, '', origin, params, facets, now).at(-1)?.id).toBe(9);
      params.set('radius', '20');
      expect(directoryResults(rows, '', origin, params, facets, now).some((c) => c.id === 9)).toBe(
        false,
      );
    }
  });
  it('improves each organic signal independently and ignores commercial fields in the full order', () => {
    const score = (c = {}, rel = 50, km = 10, slot = Infinity) => organicScore(c, rel, km, slot, now);
    const base = score();
    for (const improved of [
      score({}, 60),
      score({}, 50, 1),
      score({}, 50, 10, now + 1000),
      score({ phone: '123' }),
      score({ is_verified: true }),
      score({ requests: 10, responded: 10 }),
    ])
      expect(improved).toBeGreaterThan(base);
    const before = results('').map((c) => c.id);
    expect(
      results(
        '',
        '',
        clinics
          .map((c, i) => ({ ...c, payment: i * 100000, sponsored: true, subscription: 'premium' }))
          .reverse(),
      ).map((c) => c.id),
    ).toEqual(before);
  });
});
