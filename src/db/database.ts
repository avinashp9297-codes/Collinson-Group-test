import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

const SCHEMA = `
  -- One row per city we have geocoded. query_key is what the user typed ("paris|fr"),
  -- so repeat lookups skip the geocoding API. Coordinates for a city do not change.
  CREATE TABLE IF NOT EXISTS locations (
    id           INTEGER PRIMARY KEY,
    query_key    TEXT NOT NULL UNIQUE,
    name         TEXT NOT NULL,
    country      TEXT NOT NULL,
    country_code TEXT NOT NULL,
    admin1       TEXT,
    latitude     REAL NOT NULL,
    longitude    REAL NOT NULL,
    timezone     TEXT NOT NULL
  );

  -- One row per location per forecast day. Replaced as a whole on each refresh.
  CREATE TABLE IF NOT EXISTS weather_daily (
    location_id      INTEGER NOT NULL REFERENCES locations(id),
    date             TEXT NOT NULL,
    weather_code     INTEGER NOT NULL,
    temp_max         REAL NOT NULL,
    precipitation    REAL NOT NULL,
    snowfall         REAL NOT NULL,
    wind_speed_max   REAL NOT NULL,
    sunshine_seconds REAL NOT NULL,
    daylight_seconds REAL NOT NULL,
    snow_depth_max   REAL NOT NULL,
    PRIMARY KEY (location_id, date)
  );

  -- Wave data. Only written for coastal locations; inland locations have no rows.
  CREATE TABLE IF NOT EXISTS marine_daily (
    location_id     INTEGER NOT NULL REFERENCES locations(id),
    date            TEXT NOT NULL,
    wave_height_max REAL,
    wave_period_max REAL,
    wind_wave_height_max REAL,
    PRIMARY KEY (location_id, date)
  );

  -- When each location was last refreshed. has_marine tells "inland" apart from "never fetched".
  CREATE TABLE IF NOT EXISTS forecast_fetch (
    location_id INTEGER PRIMARY KEY REFERENCES locations(id),
    fetched_at  TEXT NOT NULL,
    has_marine  INTEGER NOT NULL
  );
`;

export function openDatabase(path: string): DatabaseSync {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}

export const db = openDatabase(config.db.path);
