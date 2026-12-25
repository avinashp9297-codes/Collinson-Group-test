import type { DailyMarine, DailyWeather, GeoLocation } from '../clients/openMeteo.js';
import { db } from './database.js';

export interface StoredLocation extends GeoLocation {
  id: number;
}

export interface StoredForecast {
  weather: DailyWeather[];
  marine: DailyMarine[] | null; // null = inland, no sea data
  fetchedAt: Date;
}

type Row = Record<string, any>;

// ---------- Locations ----------

export function findLocation(queryKey: string): StoredLocation | null {
  const r = db.prepare('SELECT * FROM locations WHERE query_key = ?').get(queryKey) as Row | undefined;
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    country: r.country,
    countryCode: r.country_code,
    admin1: r.admin1,
    latitude: r.latitude,
    longitude: r.longitude,
    timezone: r.timezone,
  };
}

export function saveLocation(queryKey: string, loc: GeoLocation): StoredLocation {
  db.prepare(
    `INSERT INTO locations (query_key, name, country, country_code, admin1, latitude, longitude, timezone)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(query_key) DO UPDATE SET name = excluded.name, country = excluded.country,
       country_code = excluded.country_code, admin1 = excluded.admin1, latitude = excluded.latitude,
       longitude = excluded.longitude, timezone = excluded.timezone`,
  ).run(queryKey, loc.name, loc.country, loc.countryCode, loc.admin1, loc.latitude, loc.longitude, loc.timezone);
  return findLocation(queryKey)!;
}

// ---------- Forecast ----------

/** Stored forecast for a location, limited to days on or after `fromDate` (YYYY-MM-DD). Null if never fetched. */
export function getStoredForecast(locationId: number, fromDate: string): StoredForecast | null {
  const fetch = db.prepare('SELECT fetched_at, has_marine FROM forecast_fetch WHERE location_id = ?').get(locationId) as
    | Row
    | undefined;
  if (!fetch) return null;

  const weather = (
    db.prepare('SELECT * FROM weather_daily WHERE location_id = ? AND date >= ? ORDER BY date').all(locationId, fromDate) as Row[]
  ).map(
    (r): DailyWeather => ({
      date: r.date,
      weatherCode: r.weather_code,
      tempMax: r.temp_max,
      precipitationSum: r.precipitation,
      snowfallSum: r.snowfall,
      windSpeedMax: r.wind_speed_max,
      sunshineSeconds: r.sunshine_seconds,
      daylightSeconds: r.daylight_seconds,
      snowDepthMax: r.snow_depth_max,
    }),
  );

  const marine = fetch.has_marine
    ? (
        db.prepare('SELECT * FROM marine_daily WHERE location_id = ? AND date >= ? ORDER BY date').all(locationId, fromDate) as Row[]
      ).map(
        (r): DailyMarine => ({
          date: r.date,
          waveHeightMax: r.wave_height_max,
          wavePeriodMax: r.wave_period_max,
          windWaveHeightMax: r.wind_wave_height_max,
        }),
      )
    : null;

  return { weather, marine, fetchedAt: new Date(fetch.fetched_at) };
}

/** Replaces everything stored for the location in one transaction, so readers never see a half-written forecast. */
export function saveForecast(locationId: number, weather: DailyWeather[], marine: DailyMarine[] | null, fetchedAt: Date): void {
  const insertWeather = db.prepare(
    `INSERT INTO weather_daily (location_id, date, weather_code, temp_max, precipitation, snowfall,
       wind_speed_max, sunshine_seconds, daylight_seconds, snow_depth_max)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertMarine = db.prepare(
    `INSERT INTO marine_daily (location_id, date, wave_height_max, wave_period_max, wind_wave_height_max)
     VALUES (?, ?, ?, ?, ?)`,
  );

  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM weather_daily WHERE location_id = ?').run(locationId);
    db.prepare('DELETE FROM marine_daily WHERE location_id = ?').run(locationId);
    for (const w of weather) {
      insertWeather.run(
        locationId, w.date, w.weatherCode, w.tempMax, w.precipitationSum, w.snowfallSum,
        w.windSpeedMax, w.sunshineSeconds, w.daylightSeconds, w.snowDepthMax,
      );
    }
    for (const m of marine ?? []) {
      insertMarine.run(locationId, m.date, m.waveHeightMax, m.wavePeriodMax, m.windWaveHeightMax);
    }
    db.prepare(
      `INSERT INTO forecast_fetch (location_id, fetched_at, has_marine) VALUES (?, ?, ?)
       ON CONFLICT(location_id) DO UPDATE SET fetched_at = excluded.fetched_at, has_marine = excluded.has_marine`,
    ).run(locationId, fetchedAt.toISOString(), marine ? 1 : 0);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}
