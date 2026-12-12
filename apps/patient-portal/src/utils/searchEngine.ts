/**
 * searchEngine.js
 * ──────────────────────────────────────────────────────────────
 * Intelligent healthcare search engine for HealthProvida.
 *
 * Provides:
 *   • Query normalization and intent resolution
 *   • Synonym-aware search across provider fields
 *   • Fuzzy/partial text matching
 *   • Coordinate-based location proximity scoring
 *   • Weighted composite ranking
 *
 * The main entry point is `searchProviders()`.
 * ──────────────────────────────────────────────────────────────
 */
import { haversineDistance } from './haversine';
import { resolveAbujaLocation, addressMatchesLocation } from './abujaLocations';
import {
  SPECIALTIES,
  CARE_SERVICES,
  PROVIDER_TYPE_SYNONYMS,
} from './healthcareSearchDictionary';

// ═════════════════════════════════════════════════════════════
//  QUERY NORMALIZATION
// ═════════════════════════════════════════════════════════════

/**
 * Normalize a raw search query: lowercase, trim, collapse whitespace,
 * strip non-essential punctuation.
 *
 * @param {string} raw
 * @returns {string}
 */
export function normalizeQuery(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Values over two are equivalent for search. Only compute the diagonal band
// reachable in two edits, keeping one extra row for adjacent transpositions.
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 3;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => Math.min(i, 3));
  let older = previous.slice();
  let current = previous.slice();
  for (let i = 1; i <= a.length; i++) {
    const start = Math.max(1, i - 2);
    const end = Math.min(b.length, i + 2);
    current[0] = Math.min(i, 3);
    if (start > 1) current[start - 1] = 3;
    for (let j = start; j <= end; j++) {
      current[j] = Math.min(3, previous[j] + 1, current[j - 1] + 1,
        previous[j - 1] + Number(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        current[j] = Math.min(current[j], older[j - 2] + 1);
      }
    }
    if (end < b.length) current[end + 1] = 3;
    [older, previous, current] = [previous, current, older];
  }
  return previous[b.length];
}

const concepts = [
  ...CARE_SERVICES.map(service => ({ type: 'service' as const, ...service })),
  ...SPECIALTIES.map(spec => ({ type: 'specialty' as const, ...spec })),
  ...Object.entries(PROVIDER_TYPE_SYNONYMS).map(([canonical, aliases]) => ({
    type: 'provider_type' as const, canonical, aliases, matchTerms: aliases,
  })),
].map(concept => ({
  ...concept,
  aliases: [concept.canonical, ...concept.aliases].map(normalizeQuery),
  matchTerms: concept.matchTerms.map(normalizeQuery),
}));

export function resolveSearchIntent(raw: string) {
  const q = normalizeQuery(raw);
  let distance = 3;
  let match: typeof concepts[number] | undefined;
  for (const concept of concepts) {
    for (const alias of concept.aliases) {
      const edits = editDistance(q, alias);
      if (edits < distance && q) {
        distance = edits;
        match = concept;
      }
    }
    if (distance === 0) break;
  }
  return {
    normalizedQuery: q,
    intentType: match?.type ?? 'general' as const,
    resolvedSpecialty: match?.type === 'specialty' ? match.canonical : null,
    searchTerms: match?.matchTerms ?? [q],
    match, distance,
  };
}

function containsPhrase(value: string, phrase: string) {
  return phrase.length > 0 && (' ' + value + ' ').includes(' ' + phrase + ' ');
}

function indexClinic(clinic: any) {
  const name = normalizeQuery(clinic.practitioner_name);
  const care: string[] = [...(clinic.specialties ?? []), ...(clinic.tags ?? []),
    ...(clinic.offerings ?? []).flatMap(o => [o.name, ...(o.specialties ?? [])])];
  const fields = [...care, clinic.practice_type, clinic.practitioner_category].filter(Boolean);
  const entries = fields.map(label => ({ label, value: normalizeQuery(label) }));
  return { name, nameWords: name.split(' '), entries };
}

const directoryIndex = new WeakMap<object, ReturnType<typeof indexClinic>>();

export function matchClinic(clinic: any, intent: ReturnType<typeof resolveSearchIntent>) {
  const q = intent.normalizedQuery;
  if (!q) return { score: 0, label: null };
  let indexed = directoryIndex.get(clinic);
  if (!indexed) {
    indexed = indexClinic(clinic);
    directoryIndex.set(clinic, indexed);
  }
  const { name, nameWords, entries } = indexed;
  const concept = intent.match;
  if (q === name) return { score: 120, label: null };

  if (concept?.type === 'service') {
    const listed = entries.find(e => concept.aliases.some(alias => containsPhrase(e.value, alias)));
    // Older directory records list modality-specific equipment under the
    // department offering it. Generic ultrasound or maternity alone is insufficient.
    const equipment = (clinic.equipment ?? []).find((item: string) =>
      containsPhrase(normalizeQuery(item), normalizeQuery(concept.canonical)));
    const department = entries.some(e => containsPhrase(e.value, 'obstetrics'));
    if (listed || (department && equipment)) {
      return { score: 105 - intent.distance, label: concept.canonical };
    }
    return { score: 0, label: null };
  }

  const exact = entries.find(e => e.value === q);
  if (exact) return { score: 105, label: exact.label };
  if (name.includes(q)) return { score: 98, label: null };
  const nameDistance = editDistance(q, name);
  if (nameDistance <= 2) return { score: 96 - nameDistance, label: null };
  const partial = entries.find(e => containsPhrase(e.value, q));
  if (partial) return { score: 90, label: partial.label };
  if (concept) {
    const matched = entries.find(e => concept.matchTerms.some(term => containsPhrase(e.value, term)));
    if (matched) return { score: 85 - intent.distance * 5, label: matched.label };
  }
  if (q.length >= 3 && nameWords.some(word => editDistance(q, word) <= 2)) {
    return { score: 75, label: null };
  }
  let score = 0;
  let label: string | null = null;
  for (const entry of entries) {
    const distance = editDistance(q, entry.value);
    if (distance <= 2 && 80 - distance > score) {
      score = 80 - distance;
      label = entry.label;
    }
  }
  if (!score && !concept && normalizeQuery(clinic.address).includes(q)) score = 15;
  return { score, label };
}

// ═════════════════════════════════════════════════════════════
//  LOCATION / PROXIMITY SCORING
// ═════════════════════════════════════════════════════════════

/**
 * Calculate a location relevance score for a clinic.
 *
 * Strategy:
 *   1. If the clinic's address text matches the location → high score
 *   2. If coordinates are available, use haversine distance with
 *      distance-decay tiers — closer = higher score
 *   3. ALL clinics get a non-zero location score so nothing is excluded
 *
 * @param {Object} clinic — shaped clinic object
 * @param {string} locationQuery — user's location search
 * @returns {{ score: number, distanceKm: number|null, tier: string }}
 */
export function calculateLocationScore(
  clinic: any,
  locationQuery?: string
): { score: number; distanceKm: number | null; tier: string } {
  if (!locationQuery || !locationQuery.trim() || locationQuery === 'Current Location') {
    return { score: 100, distanceKm: null, tier: 'none' };
  }

  const q = locationQuery.trim();

  // ── 1. Text-based address match ──────────────────────────
  const addressMatches = addressMatchesLocation(clinic.address, q);

  // ── 2. Coordinate-based distance ─────────────────────────
  const resolvedLocation = resolveAbujaLocation(q);
  let distanceKm: number | null = null;

  if (resolvedLocation && clinic.latitude != null && clinic.longitude != null) {
    distanceKm = haversineDistance(
      resolvedLocation.latitude,
      resolvedLocation.longitude,
      clinic.latitude,
      clinic.longitude
    );
  }

  // ── 3. Compute tiered score ──────────────────────────────
  // Address text match gives a bonus
  let score = 0;
  let tier = 'far';

  if (addressMatches) {
    // Clinic address literally contains the search location
    score = 100;
    tier = 'exact';
  }

  if (distanceKm != null) {
    // Distance-based scoring (always computed when coordinates exist)
    let distScore: number;
    if (distanceKm <= 2) {
      distScore = 95;
      tier = tier === 'exact' ? 'exact' : 'very_near';
    } else if (distanceKm <= 5) {
      distScore = 80;
      tier = tier === 'exact' ? 'exact' : 'near';
    } else if (distanceKm <= 10) {
      distScore = 60;
      if (tier !== 'exact') tier = 'moderate';
    } else if (distanceKm <= 20) {
      distScore = 35;
      if (tier !== 'exact') tier = 'far';
    } else {
      distScore = 15;
      if (tier !== 'exact') tier = 'very_far';
    }

    // Take the higher of text-match score and distance score
    score = Math.max(score, distScore);
  } else if (!addressMatches) {
    // No coordinates, no address match — give a baseline so it's not excluded
    score = 10;
    tier = 'unknown';
  }

  return { score, distanceKm, tier };
}

// ═════════════════════════════════════════════════════════════
//  MAIN SEARCH FUNCTION
// ═════════════════════════════════════════════════════════════

export interface SearchMeta {
  originalQuery: string;
  resolvedSpecialty: string | null;
  intentType: 'specialty' | 'service' | 'provider_type' | 'general';
  searchTerms: string[];
  hasExactLocationMatches: boolean;
  expandedToNearby: boolean;
  totalResults: number;
  locationName: string | null;
}

/**
 * Search providers with intelligent query understanding and
 * proximity-based location ranking.
 *
 * IMPORTANT: This function NEVER excludes providers based on location
 * alone. It ranks them by a composite score so nearby providers appear
 * first, but distant ones still show up.
 *
 * @param {Object[]} clinics — all clinics from ClinicsContext
 * @param {string} query — user's search query (can be empty)
 * @param {string} location — user's location query (can be empty)
 * @returns {{
 *   results: Object[],       — scored & sorted clinics
 *   searchMeta: {
 *     originalQuery: string,
 *     resolvedSpecialty: string|null,
 *     intentType: string,
 *     searchTerms: string[],
 *     hasExactLocationMatches: boolean,
 *     expandedToNearby: boolean,
 *     totalResults: number,
 *     locationName: string|null,
 *   }
 * }}
 */
export function searchProviders(
  clinics: any[],
  query?: string,
  location?: string
): { results: any[]; searchMeta: SearchMeta } {
  const hasQuery = Boolean(query && query.trim().length > 0);
  const trimmedLocation = (location || '').trim();
  const hasLocation = trimmedLocation.length > 0 && trimmedLocation !== 'Current Location';

  // ── Resolve search intent ────────────────────────────────
  const intent = resolveSearchIntent(query ?? '');

  // ── Resolve location ─────────────────────────────────────
  const resolvedLoc = hasLocation ? resolveAbujaLocation(trimmedLocation) : null;

  // ── Score every clinic ───────────────────────────────────
  let exactLocationMatchCount = 0;


  const scored = clinics.map((clinic) => {
    // Query score (0–100)
    const { score: queryScore, label } = matchClinic(clinic, intent);

    // Location score (0–100)
    const locResult = hasLocation
      ? calculateLocationScore(clinic, trimmedLocation)
      : { score: 100, distanceKm: null, tier: 'none' };

    // Track stats
    if ((!hasQuery || queryScore > 0) && (locResult.tier === 'exact' || locResult.tier === 'very_near')) {
      exactLocationMatchCount++;
    }

    // ── Composite score ────────────────────────────────────
    let compositeScore: number;
    if (hasQuery && hasLocation) {
      // Both query and location — weight query higher
      compositeScore = (queryScore * 0.6) + (locResult.score * 0.4);
    } else if (hasQuery) {
      // Query only
      compositeScore = queryScore;
    } else if (hasLocation) {
      // Location only
      compositeScore = locResult.score;
    } else {
      // No search criteria — keep original order
      compositeScore = 50;
    }

    return {
      ...clinic,
      _searchScore: compositeScore,
      _matchedCare: label,
      _queryScore: queryScore,
      _locationScore: locResult.score,
      _distanceKm: locResult.distanceKm,
      _locationTier: locResult.tier,
    };
  });

  // ── Filter: only keep clinics that match SOMETHING ───────
  const results = hasQuery ? scored.filter(c => c._queryScore > 0) : scored;

  // ── Sort by composite score (descending) ─────────────────
  results.sort((a, b) => {
    // Primary: composite search score
    const scoreDiff = b._searchScore - a._searchScore;
    if (Math.abs(scoreDiff) > 0.5) return scoreDiff;

    // Secondary: rating
    const ratingDiff = (b.rating || 0) - (a.rating || 0);
    if (ratingDiff !== 0) return ratingDiff;

    // Tertiary: number of reviews
    return (b.number_of_reviews || 0) - (a.number_of_reviews || 0);
  });

  // ── Build search metadata ────────────────────────────────
  const expandedToNearby = hasLocation && hasQuery
    && exactLocationMatchCount === 0
    && results.length > 0;

  const searchMeta: SearchMeta = {
    originalQuery: query || '',
    resolvedSpecialty: intent.resolvedSpecialty,
    intentType: intent.intentType,
    searchTerms: intent.searchTerms,
    hasExactLocationMatches: exactLocationMatchCount > 0,
    expandedToNearby,
    totalResults: results.length,
    locationName: resolvedLoc ? resolvedLoc.name : (hasLocation ? trimmedLocation : null),
  };

  return { results, searchMeta };
}
