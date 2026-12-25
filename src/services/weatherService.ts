import { fetchForecast, fetchMarine, geocode, type DailyMarine, type DailyWeather } from '../clients/openMeteo.js';
import { config } from '../config.js';
import { findLocation, getStoredForecast, saveForecast, saveLocation, type StoredLocation } from '../db/repository.js';
import { OpenMeteoError } from '../utils/errors.js';

export interface Forecast {
  location: StoredLocation;
  weather: DailyWeather[];
  marine: DailyMarine[] | null;
  fetchedAt: Date;
  /** True when a refresh was needed but Open-Meteo failed, so older stored data was served. */
  stale: boolean;
}

/** City -> stored location. Only hits the geocoding API the first time a city is requested. */
export async function resolveLocation(city: string, country?: string): Promise<StoredLocation | null> {
  const key = `${city.trim().toLowerCase()}|${country?.trim().toLowerCase() ?? ''}`;
  const known = findLocation(key);
  if (known) return known;

  const found = await geocode(city, country);
  return found ? saveLocation(key, found) : null;
}

/** Today's date (YYYY-MM-DD) in the location's own timezone. */
function todayIn(timezone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(new Date());
}

// One refresh per location at a time: concurrent requests share the same upstream call.
const refreshing = new Map<number, Promise<Forecast>>();

/**
 * Read-through cache for a location's forecast:
 *  1. Stored data that is younger than the TTL and still covers all 7 days from today is served as is.
 *  2. Otherwise refetch from Open-Meteo, store it, and serve it.
 *  3. If the refetch fails, serve whatever stored days remain (marked stale), or fail if there are none.
 */
export async function getForecast(location: StoredLocation): Promise<Forecast> {
  const stored = getStoredForecast(location.id, todayIn(location.timezone));

  const isFresh =
    stored !== null &&
    stored.weather.length >= config.openMeteo.forecastDays &&
    Date.now() - stored.fetchedAt.getTime() < config.cache.ttlMs;

  if (stored && isFresh) return { location, ...stored, stale: false };

  const inFlight = refreshing.get(location.id);
  if (inFlight) return inFlight;

  const refresh = refreshFromUpstream(location)
    .catch((err): Forecast => {
      if (err instanceof OpenMeteoError && stored && stored.weather.length > 0) {
        console.warn(`Open-Meteo refresh failed for ${location.name}, serving stored data: ${err.message}`);
        return { location, ...stored, stale: true };
      }
      throw err;
    })
    .finally(() => refreshing.delete(location.id));

  refreshing.set(location.id, refresh);
  return refresh;
}

async function refreshFromUpstream(location: StoredLocation): Promise<Forecast> {
  const [weather, marine] = await Promise.all([
    fetchForecast(location.latitude, location.longitude),
    fetchMarine(location.latitude, location.longitude),
  ]);
  const fetchedAt = new Date();
  saveForecast(location.id, weather, marine, fetchedAt);
  return { location, weather, marine, fetchedAt, stale: false };
}
