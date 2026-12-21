/**
 * Open-Meteo client. The only module that knows Open-Meteo URLs or response shapes.
 * Units are kept as returned by the API (documented on each field).
 */

import { config } from '../config.js';
import { OpenMeteoError } from '../utils/errors.js';

const { geocodingUrl, forecastUrl, marineUrl, timeoutMs, forecastDays } = config.openMeteo;

// ---------- Public types ----------

export interface GeoLocation {
  name: string;
  country: string;
  countryCode: string;
  admin1: string | null;
  latitude: number;
  longitude: number;
  timezone: string;
}

export interface DailyWeather {
  date: string; // YYYY-MM-DD, in the location's timezone
  weatherCode: number; // WMO code
  tempMax: number; // °C
  precipitationSum: number; // mm
  snowfallSum: number; // cm
  windSpeedMax: number; // km/h
  sunshineSeconds: number; // s
  daylightSeconds: number; // s
  snowDepthMax: number; // m (max of the hourly values for that day)
}

export interface DailyMarine {
  date: string;
  waveHeightMax: number | null; // m
  wavePeriodMax: number | null; // s
  windWaveHeightMax: number | null; // m
}

// ---------- Raw response shapes (only what we read) ----------

interface RawGeocoding {
  results?: Array<{
    name: string;
    latitude: number;
    longitude: number;
    country?: string;
    country_code?: string;
    admin1?: string;
    timezone?: string;
  }>;
}

interface RawForecast {
  daily: {
    time: string[];
    weather_code: number[];
    temperature_2m_max: number[];
    precipitation_sum: number[];
    snowfall_sum: number[];
    wind_speed_10m_max: number[];
    sunshine_duration: number[];
    daylight_duration: number[];
  };
  hourly: { time: string[]; snow_depth: Array<number | null> };
}

interface RawMarine {
  daily: {
    time: string[];
    wave_height_max: Array<number | null>;
    wave_period_max: Array<number | null>;
    wind_wave_height_max: Array<number | null>;
  };
}

// ---------- HTTP helper ----------

async function getJson<T>(baseUrl: string, params: Record<string, string | number>): Promise<{ status: number; body: T }> {
  const url = new URL(baseUrl);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));

  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    throw new OpenMeteoError(`Open-Meteo request failed: ${(err as Error).message}`);
  }
  const body = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, body };
}

// ---------- Geocoding ----------

/**
 * Calls the geocoding API and returns up to `count` matches for `city`
 * (empty array when nothing matches). Open-Meteo allows count 1-100.
 */
export async function searchCities(city: string, count = 10): Promise<GeoLocation[]> {
  const { status, body } = await getJson<RawGeocoding>(geocodingUrl, {
    name: city,
    count,
    language: 'en',
    format: 'json',
  });
  if (status !== 200) throw new OpenMeteoError(`Geocoding failed with status ${status}`, status);

  return (body.results ?? []).map((r) => ({
    name: r.name,
    country: r.country ?? '',
    countryCode: r.country_code ?? '',
    admin1: r.admin1 ?? null,
    latitude: r.latitude,
    longitude: r.longitude,
    timezone: r.timezone ?? 'UTC',
  }));
}

/**
 * Finds a single city. Returns the best match, or null if nothing matches.
 * `country` (optional) is an ISO code like "FR" or a country name like "France".
 */
export async function geocode(city: string, country?: string): Promise<GeoLocation | null> {
  const results = await searchCities(city, 10);
  const wanted = country?.trim().toLowerCase();
  if (!wanted) return results[0] ?? null;
  return results.find((r) => r.countryCode.toLowerCase() === wanted || r.country.toLowerCase() === wanted) ?? null;
}

// ---------- Forecast ----------

export async function fetchForecast(latitude: number, longitude: number): Promise<DailyWeather[]> {
  const { status, body } = await getJson<RawForecast>(forecastUrl, {
    latitude,
    longitude,
    daily: [
      'weather_code',
      'temperature_2m_max',
      'precipitation_sum',
      'snowfall_sum',
      'wind_speed_10m_max',
      'sunshine_duration',
      'daylight_duration',
    ].join(','),
    hourly: 'snow_depth',
    timezone: 'auto',
    forecast_days: forecastDays,
  });
  if (status !== 200) throw new OpenMeteoError(`Forecast failed with status ${status}`, status);

  // Hourly snow depth -> max per calendar day.
  const snowDepthByDate = new Map<string, number>();
  body.hourly.time.forEach((time, i) => {
    const value = body.hourly.snow_depth[i];
    if (value == null) return;
    const date = time.slice(0, 10);
    snowDepthByDate.set(date, Math.max(snowDepthByDate.get(date) ?? 0, value));
  });

  const d = body.daily;
  return d.time.map((date, i) => ({
    date,
    weatherCode: d.weather_code[i],
    tempMax: d.temperature_2m_max[i],
    precipitationSum: d.precipitation_sum[i],
    snowfallSum: d.snowfall_sum[i],
    windSpeedMax: d.wind_speed_10m_max[i],
    sunshineSeconds: d.sunshine_duration[i],
    daylightSeconds: d.daylight_duration[i],
    snowDepthMax: snowDepthByDate.get(date) ?? 0,
  }));
}

// ---------- Marine ----------

/**
 * Wave data for a point. Returns null when the point has no sea data
 * (inland places come back as HTTP 200 with every value null, or as a 400).
 */
export async function fetchMarine(latitude: number, longitude: number): Promise<DailyMarine[] | null> {
  const { status, body } = await getJson<RawMarine>(marineUrl, {
    latitude,
    longitude,
    daily: 'wave_height_max,wave_period_max,wind_wave_height_max',
    timezone: 'auto',
    forecast_days: forecastDays,
  });
  if (status === 400) return null;
  if (status !== 200) throw new OpenMeteoError(`Marine failed with status ${status}`, status);

  const d = body.daily;
  if (d.wave_height_max.every((v) => v == null)) return null;

  return d.time.map((date, i) => ({
    date,
    waveHeightMax: d.wave_height_max[i],
    wavePeriodMax: d.wave_period_max[i],
    windWaveHeightMax: d.wind_wave_height_max[i],
  }));
}
