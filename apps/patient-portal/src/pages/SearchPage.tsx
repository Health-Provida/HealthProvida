import DiagnosticTag,{imagingCenter} from "@/components/DiagnosticTag";
import ResponsiveImage from "@/components/ResponsiveImage";
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Helmet } from 'react-helmet';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Star, MapPin, Phone, Clock, Heart, Shield, Stethoscope,
  SlidersHorizontal, X, ChevronDown, ChevronUp, ArrowUpDown, Info
} from 'lucide-react';
import { useFavorites } from '@/context/FavoritesContext';
import { useClinics } from '@/context/ClinicsContext';
import { getClinicUrl } from '@/utils/slugUtils';
import { defaultFilters, facetsFor, selectedFilters, directoryResults, type Facet } from '@/utils/directorySearch';
import { localOrigins, geocodeAddress, requestDeviceOrigin, type Origin } from '@/utils/searchLocation';
import { ABUJA_AREAS } from '@/utils/abujaLocations';
import { haversineDistance } from '@/utils/haversine';
import { supabase } from '@/utils/supabase';
import { searchProviders } from '@/utils/searchEngine';

// ── Collapsible filter section ───────────────────────────────────────
function FilterGroup({ title, icon: Icon, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-gray-100 last:border-b-0">
      <button
        onClick={() => setOpen(o => !o)}
        className="flex items-center justify-between w-full py-3 px-1 text-left group"
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-gray-800">
          {Icon && <Icon className="w-4 h-4 text-blue-600" />}
          {title}
        </span>
        {open ? (
          <ChevronUp className="w-4 h-4 text-gray-400 group-hover:text-gray-600" />
        ) : (
          <ChevronDown className="w-4 h-4 text-gray-400 group-hover:text-gray-600" />
        )}
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="pb-4 px-1 space-y-1.5">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Search result card ───────────────────────────────────────────────
function SearchResultCard({ clinic }) {
  const { toggleFavorite, isFavorite } = useFavorites();
  const favorited = isFavorite(clinic.id);

  return (
    <motion.div
      layout
      data-distance-km={clinic._distanceKm ?? ''}
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.3 }}
      onClick={() => window.open(imagingCenter(clinic)?"/imaging?center="+clinic.id:getClinicUrl(clinic), '_blank')}
      className="bg-white rounded-lg shadow-md hover:shadow-xl transition-all duration-300 p-4 sm:p-6 cursor-pointer"
    >
      <div className="flex flex-col md:flex-row gap-4 sm:gap-6">
        {/* Image */}
        <div className="w-full md:w-64 h-48 md:h-40 rounded-lg overflow-hidden flex-shrink-0 bg-gradient-to-br from-blue-100 to-green-100">
          <ResponsiveImage
            className="w-full h-full object-cover"
            alt={`${clinic.practitioner_name} medical facility`}
            src={clinic.image_src}
            loading="lazy"
            decoding="async"
          />
        </div>

        {/* Content */}
        <div className="flex-1 space-y-3 sm:space-y-4 min-w-0">
          {/* Title + Favorite */}
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <h3 className="text-lg sm:text-xl font-bold text-gray-900 mb-1 truncate">{clinic.practitioner_name}</h3>
              <p className="text-sm sm:text-base text-blue-600 font-medium truncate"><DiagnosticTag clinic={clinic}/></p>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleFavorite(clinic.id);
              }}
              className={`p-2 flex-shrink-0 -mt-2 -mr-2 sm:mt-0 sm:mr-0 transition-all duration-200 hover:scale-110 ${favorited ? 'text-red-500' : 'text-gray-400 hover:text-red-500'
                }`}
              title={favorited ? 'Remove from favorites' : 'Add to favorites'}
            >
              <Heart className={`w-5 h-5 ${favorited ? 'fill-red-500' : ''}`} />
            </button>
          </div>

          {clinic._matchedCare && <p className="text-sm font-medium text-gray-800">{clinic._matchedCare}</p>}

          {clinic._offering && <p className="text-sm">{clinic._offering.name}{clinic._offering.price != null && ' · ₦' + clinic._offering.price.toLocaleString('en-NG')}</p>}
          {/* Rating & distance */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs sm:text-sm text-gray-600">
            <div className="flex items-center">
              <Star className="w-4 h-4 text-yellow-400 fill-current mr-1 flex-shrink-0" />
              <span className="font-medium">{clinic.rating}</span>
              <span className="ml-1">({clinic.number_of_reviews} reviews)</span>
            </div>
            <div className="flex items-center">
              <MapPin className="w-4 h-4 text-gray-400 mr-1 flex-shrink-0" />
              <span className="truncate">{clinic._distanceKm != null ? clinic._distanceKm.toFixed(1) + ' km' : 'Distance unavailable'}</span>
            </div>
          </div>

          {/* Address, phone, next available */}
          <div className="space-y-1.5 sm:space-y-2 text-xs sm:text-sm text-gray-600">
            <div className="flex items-start">
              <MapPin className="w-4 h-4 text-gray-400 mr-2 mt-0.5 flex-shrink-0" />
              <span className="line-clamp-2 break-words">{clinic.address}</span>
            </div>
            <div className="flex items-center">
              <Phone className="w-4 h-4 text-gray-400 mr-2 flex-shrink-0" />
              <span className="truncate">{clinic.phone}</span>
            </div>
            {Number.isFinite(clinic._nextSlot) && (
              <div className="flex items-start sm:items-center flex-col sm:flex-row">
                <div className="flex items-center">
                  <Clock className="w-4 h-4 text-gray-400 mr-2 flex-shrink-0" />
                  <span>Next available: </span>
                </div>
                <span className="text-green-600 font-medium sm:ml-1 mt-0.5 sm:mt-0">{new Date(clinic._nextSlot).toLocaleString('en-NG', {timeZone:'Africa/Lagos', dateStyle:'medium', timeStyle:'short'})}</span>
              </div>
            )}
          </div>

          {/* Tags */}
          <div className="flex flex-wrap gap-1.5 sm:gap-2">
            {(clinic.tags || []).slice(0, 3).map((tag, i) => (
              <span
                key={i}
                className="px-2 sm:px-3 py-1 bg-blue-50 text-blue-700 rounded-full text-[10px] sm:text-xs font-medium whitespace-nowrap"
              >
                {tag}
              </span>
            ))}
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              onClick={(e) => {
                e.stopPropagation();
                window.open(imagingCenter(clinic)?"/imaging?center="+clinic.id:getClinicUrl(clinic), '_blank');
              }}
              className="w-full sm:w-auto bg-gradient-to-r from-blue-600 to-green-600 hover:from-blue-700 hover:to-green-700 text-white py-2 px-4 rounded-lg font-medium transition flex justify-center items-center"
            >
              Book Appointment
            </button>
            {!imagingCenter(clinic)&&<a
              href={`tel:${clinic.phone}`}
              onClick={(e) => e.stopPropagation()}
              className="w-full sm:w-auto border-2 border-gray-300 text-gray-700 py-2 px-4 rounded-lg font-medium hover:bg-gray-50 transition flex items-center justify-center gap-2"
            >
              <Phone className="w-4 h-4" />
              Call Now
            </a>}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════════════════
// MAIN SEARCH PAGE
// ═══════════════════════════════════════════════════════════════════════
export default function SearchPage() {

  const [searchParams, setSearchParams] = useSearchParams();
  const { clinics, loading, error, refetch } = useClinics();
  const searchQuery = searchParams.get('q') || '';
  const locationQuery = searchParams.get('location') || '';
  const [searchInput, setSearchInput] = useState(searchQuery);
  const [locationInput, setLocationInput] = useState(locationQuery);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [config, setConfig] = useState(defaultFilters);
  const [message, setMessage] = useState('');
  const [choices, setChoices] = useState<Origin[]>([]);
  const [resolvedFor, setResolvedFor] = useState('');
  const [deviceVersion, setDeviceVersion] = useState(0);
  const [deviceError, setDeviceError] = useState('');
  const deviceRequest = useRef(0);
  const sortBy = searchParams.get('sort') || 'relevance';
  const facets = useMemo(() => facetsFor(clinics, config), [clinics, config]);
  const selected = selectedFilters(searchParams, facets);
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') void refetch(); };
    const timer = window.setInterval(refresh,60000);
    document.addEventListener('visibilitychange',refresh);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange',refresh); };
  }, [refetch]);

  useEffect(() => {
    let active = true;
    if (supabase) {
      supabase.from('patient_search_config').select('filters').eq('version', 1).maybeSingle()
        .then(({ data }) => { if (active && Array.isArray(data?.filters)) setConfig(data.filters); });
    }
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  useEffect(() => setSearchInput(searchQuery), [searchQuery]);
  useEffect(() => { setLocationInput(locationQuery); setDeviceError(''); }, [locationQuery]);
  useEffect(() => {
    if (searchInput.trim() === searchQuery) return;
    const timer = window.setTimeout(() => setSearchParams(prev => {
      const next = new URLSearchParams(prev);
      if (searchInput.trim()) next.set('q', searchInput.trim()); else next.delete('q');
      return next;
    }, {replace:true}), 150);
    return () => window.clearTimeout(timer);
  }, [searchInput, searchParams]);

  const local = useMemo(() => localOrigins(locationQuery, clinics), [locationQuery, clinics, deviceVersion]);
  useEffect(() => {
    let active = true;
    setChoices([]); setMessage(''); setResolvedFor('');
    if (loading || !locationQuery || local.length === 1) return;
    if (local.length > 1) { setChoices(local); return; }
    if (locationQuery === 'Near me') { setMessage('Select Use my location to find nearby providers.'); return; }
    setMessage('Finding address…');
    geocodeAddress(locationQuery).then(results => {
      if (!active) return;
      setChoices(results); setResolvedFor(locationQuery);
      setMessage(results.length ? '' : 'Address unavailable. Enter a district, landmark or another address.');
    }).catch(() => { if (active) setMessage('Address unavailable. Enter a district or another address.'); });
    return () => { active = false; };
  }, [locationQuery, local, loading]);
  const origin = local.length === 1 ? local[0] : resolvedFor === locationQuery && choices.length === 1 ? choices[0] : null;
  function update(changes: Record<string,string | null>) {
    const next = new URLSearchParams(searchParams);
    for (const [key,value] of Object.entries(changes)) {
      if (value) next.set(key,value); else next.delete(key);
    }
    setSearchParams(next);
  }
  async function nearMe() {
    const request = ++deviceRequest.current;
    try {
      await requestDeviceOrigin();
      if (request !== deviceRequest.current) return;
      setDeviceVersion(v => v + 1); setDeviceError('');
      update({location:'Near me',area:null,sort:'distance-asc'});
    } catch (e) { if (request === deviceRequest.current) setDeviceError((e as Error).message); }
  }
  const handleSearchSubmit = e => {
    e.preventDefault(); deviceRequest.current++;
    update({q:searchInput.trim(), location:locationInput.trim(), area:null});
  };
  const {results: candidates, searchMeta} = useMemo(() => searchProviders(clinics, searchQuery), [clinics, searchQuery]);
  const filteredClinics = useMemo(() => locationQuery && !origin ? [] :
    directoryResults(candidates, searchQuery, origin, searchParams, facets, now),
    [candidates, searchQuery, origin, searchParams, facets, now, locationQuery]);
  function toggle(f: Facet, value: string) {
    if (f.key === 'area') { update({location:selected.area?.includes(value) ? null : value, area:selected.area?.includes(value) ? null : value,radius:null}); return; }
    const next = new URLSearchParams(searchParams);
    const previous = selected[f.key] || [];
    next.delete(f.key);
    if (f.multi) for (const v of previous.filter(v => v !== value)) next.append(f.key, v);
    if (!previous.includes(value)) next.append(f.key, value);
    if (f.key === 'radius') next.delete('area');
    setSearchParams(next);
  }
  const chips = facets.flatMap(f => f.options.filter(o => selected[f.key]?.includes(o.value))
    .map(o => ({label:o.label, key:f.key, remove:() => toggle(f, o.value), value:o.value})));
  if (locationQuery && !selected.area?.includes(locationQuery)) {
    chips.unshift({key:'location',value:locationQuery,label:locationQuery,remove:() => update({location:null,radius:null})});
  }
  const activeFilterCount = chips.length;
  function clearAllFilters() {
    const next = new URLSearchParams();
    if (searchQuery) next.set('q', searchQuery);
    setSearchParams(next);
  }
  const filterSidebarContent = (
    <div className="space-y-3">
      {facets.map(f => <FilterGroup key={f.key} title={f.label} icon={null} defaultOpen={false}>
        {f.key === 'radius' && !origin && <p>Select a location to choose a radius.</p>}
        {f.options.map(o => <label key={o.value} className="flex gap-2 py-1 text-sm">
          <input type="checkbox" disabled={f.key === 'radius' && !origin} checked={selected[f.key]?.includes(o.value) || false}
            onChange={() => toggle(f,o.value)} />{o.label}
        </label>)}
      </FilterGroup>)}
      {activeFilterCount > 0 && <button onClick={clearAllFilters}>Clear all filters</button>}
    </div>
  );
  const suggestions: {label:string; apply:()=>void}[] = [];
  if (!loading && !error && !filteredClinics.length && (!locationQuery || origin)) {
    const count = (params: URLSearchParams, point: Origin | null) => directoryResults(candidates,searchQuery,point,params,facets,now).length;
    for (const chip of chips) {
      const next = new URLSearchParams(searchParams);
      next.delete(chip.key, chip.value);
      const removesOrigin = chip.key === 'area' || chip.key === 'location';
      if (removesOrigin) { next.delete('location'); next.delete('radius'); }
      const n = count(next, removesOrigin ? null : origin);
      if (n) suggestions.push({label:'Remove ' + chip.label + ' · ' + n, apply:() => setSearchParams(next)});
    }
    if (origin) {
      const radius = Number(searchParams.get('radius'));
      for (const option of facets.find(f => f.key === 'radius')?.options ?? []) {
        if (!radius || Number(option.value) <= radius) continue;
        const next = new URLSearchParams(searchParams);
        next.set('radius',option.value);
        const n = count(next,origin);
        if (n) { suggestions.push({label:option.label+' · '+n,apply:() => setSearchParams(next)}); break; }
      }
      const nearby = ABUJA_AREAS.map(a => ({...a, km:haversineDistance(origin.latitude,origin.longitude,a.latitude,a.longitude)})).sort((a,b) => a.km-b.km);
      let shown = 0;
      for (const a of nearby) {
        if (a.name === origin.name || shown >= 3) continue;
        const next = new URLSearchParams(searchParams);
        next.delete('radius'); next.set('area',a.name); next.set('location',a.name);
        const n = count(next,{...a,kind:'district'});
        if (n) { suggestions.push({label:'Search '+a.name+' · '+n, apply:() => setSearchParams(next)}); shown++; }
      }
    }
  }
  return (
    <>
      <Helmet>
        <title>
          {searchQuery
            ? `"${searchQuery}" — Search Clinics | HealthProvida`
            : 'Search Clinics | HealthProvida'}
        </title>
        <meta
          name="description"
          content="Search and filter healthcare providers by HMO, specialty, rating, and more on HealthProvida."
        />
      <meta property="og:type" content="website" />
        <meta property="og:title" content={searchQuery
            ? `"${searchQuery}" — Search Clinics | HealthProvida`
            : 'Search Clinics | HealthProvida'} />
        <meta property="og:description" content="Search and filter healthcare providers by HMO, specialty, rating, and more on HealthProvida." />
        <meta property="og:url" content={window.location.origin + window.location.pathname} />
      </Helmet>

      <div className="min-h-screen bg-gray-50/70">

        {/* ── Top bar ────────────────────────────────────────────────── */}
        <div className="bg-white border-b border-gray-200 relative z-30">
          <div className="container mx-auto px-4 py-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              {/* Search bar */}
              <form onSubmit={handleSearchSubmit} className="flex-1 min-w-0">
                <div className="flex flex-col sm:flex-row gap-2 sm:gap-0 sm:items-center sm:border sm:border-gray-200 sm:rounded-xl sm:bg-gray-50 sm:focus-within:ring-2 sm:focus-within:ring-blue-500 sm:focus-within:border-transparent sm:focus-within:bg-white sm:transition-colors">
                  {/* What field */}
                  <div className="relative flex items-center flex-1 min-w-0">
                    <Search className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-gray-400 pointer-events-none" />
                    <input
                      id="search-bar-input"
                      type="text"
                      placeholder="Specialty, service, symptom or provider..."
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      className="w-full min-w-0 pl-10 sm:pl-12 pr-3 py-2.5 sm:py-3.5 border border-gray-200 sm:border-0 rounded-xl sm:rounded-none text-sm sm:text-base text-gray-700 placeholder-gray-400 bg-gray-50 sm:bg-transparent focus:outline-none focus:ring-2 sm:focus:ring-0 focus:ring-blue-500 focus:border-transparent focus:bg-white sm:focus:bg-transparent transition-colors"
                    />
                  </div>
                  {/* Divider */}
                  <div className="hidden sm:block w-px h-7 bg-gray-200 flex-shrink-0" />
                  {/* Where field */}
                  <div className="relative flex items-center flex-1 min-w-0 sm:max-w-[240px]">
                    <MapPin className="absolute left-3.5 sm:left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      aria-label="Search location" placeholder="District, landmark or address"
                      value={locationInput}
                      onChange={(e) => setLocationInput(e.target.value)}
                      className="w-full min-w-0 pl-10 sm:pl-9 pr-3 py-2.5 sm:py-3.5 border border-gray-200 sm:border-0 rounded-xl sm:rounded-none text-sm sm:text-base text-gray-700 placeholder-gray-400 bg-gray-50 sm:bg-transparent focus:outline-none focus:ring-2 sm:focus:ring-0 focus:ring-blue-500 focus:border-transparent focus:bg-white sm:focus:bg-transparent transition-colors"
                    />
                  </div>
                  <button type="button" onClick={nearMe} className="text-sm text-blue-700 px-2">Use my location</button>
                  {/* Search button */}
                  <button
                    type="submit"
                    className="sm:mr-1.5 bg-gradient-to-r from-blue-600 to-green-600 hover:from-blue-700 hover:to-green-700 text-white px-4 sm:px-4 py-2.5 sm:py-2 rounded-xl sm:rounded-lg text-sm font-medium transition-all duration-200 active:scale-95 flex-shrink-0"
                  >
                    Search
                  </button>
                </div>
                {(deviceError || message) && <p role="status" className="text-sm py-1">{deviceError || message}</p>}
                {choices.length > 1 && <fieldset><legend>Choose an address</legend>{choices.map(c =>
                  <button type="button" key={c.name} className="block text-blue-700" onClick={() => update({location:c.name})}>{c.name}</button>)}</fieldset>}
              </form>

              {/* Right: result count + sort + mobile filter btn */}
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 flex-shrink-0">
                <Link className="text-sm font-semibold text-blue-700 hover:underline" to={"/imaging?q=" + encodeURIComponent(searchInput)}>Find imaging centers</Link> <Link className="text-sm font-semibold text-emerald-800" to={"/laboratories?q="+encodeURIComponent(searchInput)}>Compare laboratory tests</Link>
                {/* Result count */}
                <span role="status" data-testid="result-count" className="text-xs sm:text-sm text-gray-500">
                  {loading ? (
                    <span className="animate-pulse">Searching…</span>
                  ) : (
                    <>
                      <span className="font-semibold text-gray-800">{filteredClinics.length}</span>{' '}
                      {filteredClinics.length === 1 ? 'result' : 'results'}
                      {searchQuery && (
                        <> for "<span className="font-medium text-gray-700">{searchQuery}</span>"</>
                      )}
                    </>
                  )}
                </span>

                {activeFilterCount > 0 && (
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs font-semibold whitespace-nowrap">
                    {activeFilterCount} {activeFilterCount === 1 ? 'filter' : 'filters'}
                  </span>
                )}

                {/* Mobile filter toggle */}
                <button
                  onClick={() => setMobileFiltersOpen(true)}
                  className="lg:hidden flex items-center gap-1.5 px-3 py-2 border border-gray-200 rounded-lg text-xs sm:text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  Filters
                  {activeFilterCount > 0 && (
                    <span className="px-1.5 py-0.5 bg-blue-600 text-white text-[10px] font-bold rounded-full min-w-[18px] text-center">
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                {/* Sort dropdown */}
                <div className="flex items-center gap-2 flex-1 sm:flex-none">
                  <ArrowUpDown className="w-4 h-4 text-gray-400 hidden sm:block" />
                  <select
                    value={sortBy}
                    aria-label="Sort results" onChange={(e) => update({sort:e.target.value})}
                    className="w-full sm:w-auto px-3 py-2 border border-gray-200 rounded-lg text-xs sm:text-sm bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer min-w-0 sm:min-w-[160px]"
                  >
                    <option value="relevance">Sort by: Relevance</option>
                    <option disabled={!origin} value="distance-asc">Distance: Nearest</option>
                    <option disabled={!origin} value="distance-desc">Distance: Farthest</option>
                    <option value="rating-desc">Rating: Highest</option>
                    <option value="reviews-desc">Most Reviews</option>
                    <option value="name-asc">Name: A → Z</option>
                    <option value="name-desc">Name: Z → A</option>
                  </select>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ── Main content ───────────────────────────────────────────── */}
        <div className="container mx-auto px-4 py-6">
          <div className="flex gap-6">
            {/* Desktop sidebar */}
            <aside className="hidden lg:block w-72 xl:w-80 flex-shrink-0">
              <div className="sticky top-6 bg-white rounded-xl shadow-sm border border-gray-100 p-5 max-h-[calc(100vh-48px)] overflow-y-auto [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-gray-200 [&::-webkit-scrollbar-thumb]:rounded-full" style={{ scrollbarWidth: 'thin' }}>
                {filterSidebarContent}
              </div>
            </aside>

            {/* Results */}
            <main className="flex-1 min-w-0">
              {/* Active filter chips */}
              {activeFilterCount > 0 && (
                <div className="flex flex-wrap gap-2 mb-4">
                  {chips.map(chip => <button key={chip.key + chip.value} onClick={chip.remove} aria-label={'Remove ' + chip.label}
                    className="flex items-center gap-1 rounded-full bg-blue-50 text-blue-800 px-3 py-1 text-sm">
                    {chip.label}<X className="w-3 h-3" /></button>)}
                  <button
                    onClick={clearAllFilters}
                    className="px-3 py-1.5 text-xs font-medium text-red-600 hover:text-red-700 hover:bg-red-50 rounded-full transition-colors"
                  >
                    Clear all
                  </button>
                </div>
              )}

              {/* Results list */}
              <div className="space-y-4">
                {loading ? (
                  // Skeleton
                  Array.from({ length: 4 }).map((_, i) => (
                    <div key={i} className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden animate-pulse">
                      <div className="flex flex-col md:flex-row">
                        <div className="w-full md:w-64 lg:w-72 h-52 md:h-48 bg-gradient-to-br from-gray-200 to-gray-300 flex-shrink-0" />
                        <div className="flex-1 p-5 space-y-4">
                          <div className="flex justify-between">
                            <div className="space-y-2 flex-1">
                              <div className="h-5 bg-gray-200 rounded w-2/3" />
                              <div className="h-4 bg-gray-200 rounded w-1/3" />
                            </div>
                            <div className="w-14 h-12 bg-blue-100 rounded-lg" />
                          </div>
                          <div className="flex gap-4">
                            <div className="h-4 bg-gray-200 rounded w-24" />
                            <div className="h-4 bg-gray-200 rounded w-16" />
                          </div>
                          <div className="space-y-2">
                            <div className="h-4 bg-gray-200 rounded w-full" />
                            <div className="h-4 bg-gray-200 rounded w-2/3" />
                          </div>
                          <div className="flex gap-2">
                            <div className="h-5 bg-blue-50 rounded-md w-20" />
                            <div className="h-5 bg-blue-50 rounded-md w-24" />
                            <div className="h-5 bg-blue-50 rounded-md w-16" />
                          </div>
                          <div className="flex gap-3 pt-2 border-t border-gray-50">
                            <div className="h-10 bg-gradient-to-r from-blue-100 to-green-100 rounded-lg flex-1" />
                            <div className="h-10 bg-gray-100 rounded-lg w-28" />
                          </div>
                        </div>
                      </div>
                    </div>
                  ))
                ) : error ? (
                  <div className="text-center py-16 bg-white rounded-xl shadow-sm border border-gray-100">
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-red-50 rounded-full mb-4">
                      <svg className="w-8 h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
                      </svg>
                    </div>
                    <p className="text-gray-900 text-lg font-semibold mb-2">Unable to load clinics</p>
                    <p className="text-gray-500 mb-4">{error}</p>
                    <button
                      onClick={() => window.location.reload()}
                      className="bg-gradient-to-r from-blue-600 to-green-600 hover:from-blue-700 hover:to-green-700 text-white py-2 px-6 rounded-lg font-medium transition"
                    >
                      Try Again
                    </button>
                  </div>
                ) : filteredClinics.length > 0 ? (
                  <>
                    {/* Contextual search feedback */}
                    {searchMeta.expandedToNearby && locationQuery && (
                      <div className="flex items-center gap-2 px-4 py-3 bg-blue-50 border border-blue-100 rounded-lg mb-4 text-sm text-blue-700">
                        <Info className="w-4 h-4 flex-shrink-0" />
                        <span>
                          {searchMeta.resolvedSpecialty
                            ? `Showing ${searchMeta.resolvedSpecialty.toLowerCase()} providers near ${searchMeta.locationName || locationQuery}`
                            : `Showing providers near ${searchMeta.locationName || locationQuery}`
                          }
                        </span>
                      </div>
                    )}
                    {searchMeta.resolvedSpecialty && searchQuery && searchMeta.resolvedSpecialty.toLowerCase() !== searchQuery.toLowerCase() && !searchMeta.expandedToNearby && (
                      <div className="flex items-center gap-2 px-4 py-3 bg-gray-50 border border-gray-100 rounded-lg mb-4 text-sm text-gray-600">
                        <Info className="w-4 h-4 flex-shrink-0" />
                        <span>
                          Showing results for <span className="font-medium text-gray-800">{searchMeta.resolvedSpecialty.toLowerCase()}</span> specialists
                        </span>
                      </div>
                    )}
                    <AnimatePresence mode="popLayout">
                      {filteredClinics.map(clinic => (
                        <SearchResultCard key={clinic.id} clinic={clinic} />
                      ))}
                    </AnimatePresence>
                  </>
                ) : (
                  <div className="text-center py-16 bg-white rounded-xl shadow-sm border border-gray-100">
                    <div className="inline-flex items-center justify-center w-16 h-16 bg-gray-100 rounded-full mb-4">
                      <Search className="w-7 h-7 text-gray-400" />
                    </div>
                    <p className="text-gray-900 text-lg font-semibold mb-2">No healthcare providers found</p>
                    <p className="text-gray-500 mb-4 max-w-md mx-auto">
                      {searchQuery && locationQuery
                        ? `No results for "${searchQuery}" near ${locationQuery}. Try a different search or location.`
                        : searchQuery
                          ? `No results for "${searchQuery}" with the current filters.`
                          : 'No healthcare providers match the current filters.'}
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3 justify-center">
                      {suggestions.map(s => <button key={s.label} className="rounded px-3 py-2 text-blue-700" onClick={s.apply}>{s.label}</button>)}
                      {activeFilterCount > 0 && (
                        <button
                          onClick={clearAllFilters}
                          className="px-5 py-2.5 border-2 border-gray-200 text-gray-700 rounded-lg font-medium hover:bg-gray-50 transition"
                        >
                          Clear all filters
                        </button>
                      )}
                      {searchQuery && (
                        <button
                          onClick={() => { setSearchInput(''); update({q:null}); }}
                          className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-green-600 hover:from-blue-700 hover:to-green-700 text-white rounded-lg font-medium transition"
                        >
                          Clear search
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </main>
          </div>
        </div>
      </div>

      {/* ── Mobile filter drawer ─────────────────────────────────────── */}
      <AnimatePresence>
        {mobileFiltersOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileFiltersOpen(false)}
              className="fixed inset-0 bg-black/50 z-50 lg:hidden"
            />
            {/* Drawer */}
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed inset-y-0 left-0 w-80 max-w-[85vw] bg-white z-50 shadow-2xl lg:hidden flex flex-col"
            >
              {/* Drawer header */}
              <div className="flex items-center justify-between p-4 border-b border-gray-100">
                <h2 className="text-lg font-bold text-gray-900">Filters</h2>
                <button
                  onClick={() => setMobileFiltersOpen(false)}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5 text-gray-500" />
                </button>
              </div>
              {/* Drawer content */}
              <div className="flex-1 overflow-y-auto p-4" style={{ scrollbarWidth: 'thin' }}>
                {filterSidebarContent}
              </div>
              {/* Drawer footer */}
              <div className="p-4 border-t border-gray-100 bg-gray-50">
                <button
                  onClick={() => setMobileFiltersOpen(false)}
                  className="w-full bg-gradient-to-r from-blue-600 to-green-600 hover:from-blue-700 hover:to-green-700 text-white py-3 rounded-xl font-semibold text-sm transition-all shadow-sm"
                >
                  Show {filteredClinics.length} results
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
