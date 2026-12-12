import { ABUJA_AREAS } from './abujaLocations';
import { loadGoogleMaps } from './googleMaps';

export interface Origin {
  name: string;
  latitude: number;
  longitude: number;
  kind: 'district' | 'landmark' | 'address' | 'device';
}

const landmarks: Origin[] = [
  { name: 'Jabi Lake Mall', latitude: 9.0764, longitude: 7.4217, kind: 'landmark' },
  { name: 'Jabi Lake', latitude: 9.0734, longitude: 7.4214, kind: 'landmark' },
  { name: 'Eagle Square', latitude: 9.0561, longitude: 7.4886, kind: 'landmark' },
];
const clean = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const addresses = new Map<string, Origin[]>();
let device: Origin | undefined;

export function requestDeviceOrigin(): Promise<Origin> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation)
      return reject(new Error('Device location is unavailable. Enter an address or district.'));
    navigator.geolocation.getCurrentPosition(
      (position) => {
        device = {
          name: 'Near me',
          kind: 'device',
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        };
        resolve(device);
      },
      () => reject(new Error('Device location unavailable. Enter an address or district.')),
      { timeout: 8000, maximumAge: 60000 },
    );
  });
}

export function districtOf(address: string) {
  const text = ' ' + clean(address || '') + ' ';
  return ABUJA_AREAS.find((area) => area.aliases.some((alias) => text.includes(' ' + alias + ' ')))
    ?.name;
}

export function localOrigins(input: string, clinics: any[]): Origin[] {
  const q = clean(input);
  if (!q) return [];
  if (q === 'near me') return device ? [device] : [];
  const landmark = landmarks.find((place) => clean(place.name) === q);
  if (landmark) return [landmark];
  const area = ABUJA_AREAS.find((place) => place.aliases.includes(q) || clean(place.name) === q);
  if (area) return [{ ...area, kind: 'district' }];
  const matches = clinics.filter(
    (c) =>
      q.length >= 5 &&
      clean(c.address || '').includes(q) &&
      Number.isFinite(c.latitude) &&
      Number.isFinite(c.longitude),
  );
  if (matches.length)
    return matches.map((c) => ({
      name: c.address,
      latitude: c.latitude,
      longitude: c.longitude,
      kind: 'address',
    }));
  return addresses.get(q) ?? [];
}

export async function geocodeAddress(input: string): Promise<Origin[]> {
  const google = await loadGoogleMaps();
  if (!google) return [];
  const { results } = await new google.maps.Geocoder().geocode({
    address: input,
    componentRestrictions: { country: 'NG' },
  });
  const choices: Origin[] = results.map((r) => ({
    name: r.formatted_address,
    latitude: r.geometry.location.lat(),
    longitude: r.geometry.location.lng(),
    kind: 'address',
  }));
  addresses.set(clean(input), choices);
  choices.forEach((option) => addresses.set(clean(option.name), [option]));
  return choices;
}
