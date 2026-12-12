import defaults from '../constants/searchFilters.json';
import { ABUJA_AREAS } from './abujaLocations';
import { haversineDistance } from './haversine';
import { districtOf, type Origin } from './searchLocation';
import { matchClinic, resolveSearchIntent } from './searchEngine';

export type Option = { value: string; label: string; min?: number; max?: number };
export type Filter = {
  key: string;
  label: string;
  options?: Option[];
  multi?: boolean;
  source?: string;
  enabled?: boolean;
};
export type Facet = Filter & { options: Option[] };
export const defaultFilters: Filter[] = defaults.filters;
export type Offering = {
  key: string;
  name: string;
  specialties?: string[];
  price?: number;
  gender?: string;
  languages?: string[];
  home?: boolean;
  districts?: string[];
  acceptsClinicSlots?: boolean;
};
const option = (value: string) => ({ value, label: value });

export function facetsFor(clinics: any[], config: Filter[]): Facet[] {
  const offerings: Offering[] = clinics.flatMap((c) => c.offerings ?? []);
  const sources: Record<string, string[]> = {
    districts: ABUJA_AREAS.map((a) => a.name),
    gender: offerings.flatMap((o) => o.gender || []),
    language: offerings.flatMap((o) => o.languages ?? []),
    hmo: clinics.flatMap((c) => c.supportedHMOs ?? []),
    type: clinics.flatMap((c) => [c.practitioner_category, c.practice_type]),
    specialty: clinics.flatMap((c) => c.specialties ?? []),
  };
  return config
    .filter((f) => f.enabled !== false && defaultFilters.some((allowed) => allowed.key === f.key))
    .map((f) => ({
      ...f,
      options:
        f.options ?? [...new Set((sources[f.source ?? ''] ?? []).filter(Boolean))].sort().map(option),
    }));
}

export function selectedFilters(params: URLSearchParams, facets: Facet[]) {
  const selected: Record<string, string[]> = {};
  for (const f of facets) {
    const values = params.getAll(f.key).filter((v) => f.options.some((o) => o.value === v));
    selected[f.key] = f.multi ? [...new Set(values)] : values.slice(0, 1);
  }
  return selected;
}

const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const dayMs = 86400000;
export function lagosDay(now: number) {
  return new Date(now + 3600000).toISOString().slice(0, 10);
}

export function isOpen(hours: any[], now: number) {
  const local = new Date(now + 3600000);
  const day = local.getUTCDay();
  const time = local.toISOString().slice(11, 19);
  return hours.some((h) => {
    if (!h.is_open || !h.open_time || !h.close_time) return false;
    const start = h.open_time.slice(0, 5),
      end = h.close_time.slice(0, 5),
      clock = time.slice(0, 5);
    if (start < end) return h.day === dayNames[day] && clock >= start && clock < end;
    return (
      (h.day === dayNames[day] && clock >= start) || (h.day === dayNames[(day + 6) % 7] && clock < end)
    );
  });
}

function nextSlot(slots: any[], now: number, key?: string) {
  let earliest = Infinity;
  for (const slot of slots) {
    if (slot.is_booked || (key && key !== slot.search_offering_key)) continue;
    const time = Date.parse(slot.slot_date + 'T' + slot.slot_time + '+01:00');
    if (time >= now && time < earliest) earliest = time;
  }
  return earliest;
}

// The inputs here are the complete organic ranking contract. All components
// except text relevance are normalized to [0, 1]. Unknown response rates
// start at 50% with ten requests of prior weight.
export function organicScore(
  c: any,
  relevance: number,
  distance: number | null,
  next: number,
  now: number,
) {
  const completeness =
    [c.address, c.phone, c.image_url, c.specialties?.length, c.practice_type].filter(Boolean).length / 5;
  const quality =
    (c.is_verified ? 0.5 : 0) +
    (0.5 * ((c.verifiedRating || 0) * (c.verifiedReviews || 0) + 35)) /
      (5 * ((c.verifiedReviews || 0) + 10));
  const response = ((c.responded ?? 0) + 5) / ((c.requests ?? 0) + 10);
  const availability = Number.isFinite(next) ? 1 / (1 + (next - now) / dayMs) : 0;
  return (
    relevance * 0.65 +
    (distance == null ? 0 : 14 / (1 + distance / 5)) +
    8 * availability +
    4 * completeness +
    5 * quality +
    4 * Math.min(1, response)
  );
}

export function directoryResults(
  candidates: any[],
  query: string,
  origin: Origin | null,
  params: URLSearchParams,
  facets: Facet[],
  now: number,
) {
  const f = selectedFilters(params, facets);
  const intent = resolveSearchIntent(query);
  const first = (key: string) => f[key]?.[0];
  const area = first('area') || (origin?.kind === 'district' && !first('radius') ? origin.name : '');
  const price = facets.find((f) => f.key === 'price')?.options.find((o) => o.value === first('price'));
  const end = new Date(lagosDay(now) + 'T00:00:00+01:00').getTime();
  const weekday = new Date(now + 3600000).getUTCDay();
  const deadline = end + dayMs * (first('when') === 'today' ? 1 : 7 - ((weekday + 6) % 7));
  const result: any[] = [];
  for (const c of candidates) {
    const district = districtOf(c.address);
    if (area && district !== area) continue;
    if (f.hmo?.some((v) => !c.supportedHMOs?.includes(v))) continue;
    if (f.type?.length && !f.type.some((v) => v === c.practice_type || v === c.practitioner_category))
      continue;
    if (f.specialty?.length && !f.specialty.some((v) => c.specialties?.includes(v))) continue;
    if (first('rating') && c.rating < Number(first('rating'))) continue;
    if (first('open') && (c.closures?.includes(lagosDay(now)) || !isOpen(c.operatingHours ?? [], now)))
      continue;
    const distance =
      origin && Number.isFinite(c.latitude) && Number.isFinite(c.longitude)
        ? haversineDistance(origin.latitude, origin.longitude, c.latitude, c.longitude, false)
        : null;
    if (first('radius') && (distance == null || distance > Number(first('radius')))) continue;

    const specific = Boolean(
      query && c._matchedCare && ![c.practice_type, c.practitioner_category].includes(c._matchedCare),
    );
    const eligibleOffers: Offering[] = (c.offerings ?? []).filter(
      (o: Offering) =>
        !specific ||
        matchClinic({ practitioner_name: o.name, specialties: o.specialties, tags: [o.name] }, intent)
          .score > 0,
    );
    let next = nextSlot(c.searchSlots ?? [], now);
    let matched: Offering | undefined;
    if (first('gender') || first('language') || first('home') || price || (specific && first('when'))) {
      next = Infinity;
      for (const o of eligibleOffers) {
        if (first('gender') && o.gender !== first('gender')) continue;
        if (first('language') && !o.languages?.includes(first('language')!)) continue;
        if (
          price &&
          (o.price == null || o.price < (price.min ?? 0) || o.price > (price.max ?? Infinity))
        )
          continue;
        if (
          first('home') &&
          (!o.home || (o.districts?.length && !o.districts.includes(area || origin?.name || '')))
        )
          continue;
        const slot = nextSlot(c.searchSlots ?? [], now, o.acceptsClinicSlots ? undefined : o.key);
        if (first('when') && slot >= deadline) continue;
        if (!matched || slot < next) matched = o;
        next = Math.min(next, slot);
      }
      if (!matched) continue;
    } else if (specific) {
      next = Math.min(
        Infinity,
        ...eligibleOffers.map((o) =>
          nextSlot(c.searchSlots ?? [], now, o.acceptsClinicSlots ? undefined : o.key),
        ),
      );
    }
    if (first('when') && next >= deadline) continue;
    result.push({
      ...c,
      _distanceKm: distance,
      _offering: matched,
      _nextSlot: next,
      _searchScore: organicScore(c, c._queryScore, distance, next, now),
    });
  }
  const sort = params.get('sort');
  return result.sort((a, b) => {
    let order = 0;
    if (sort?.startsWith('distance-') && origin) {
      if (a._distanceKm == null || b._distanceKm == null)
        order = Number(a._distanceKm == null) - Number(b._distanceKm == null);
      else order = (a._distanceKm - b._distanceKm) * (sort === 'distance-desc' ? -1 : 1);
    } else if (sort === 'rating-desc') order = b.rating - a.rating;
    else if (sort === 'reviews-desc') order = b.number_of_reviews - a.number_of_reviews;
    else if (sort?.startsWith('name-'))
      order = a.practitioner_name.localeCompare(b.practitioner_name) * (sort === 'name-desc' ? -1 : 1);
    else {
      order =
        Number(b._queryScore === 120) - Number(a._queryScore === 120) || b._searchScore - a._searchScore;
    }
    return order || a.id - b.id;
  });
}
