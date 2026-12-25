export const config = {
  port: Number(process.env.PORT ?? 4000),
  openMeteo: {
    geocodingUrl: process.env.GEOCODING_URL ?? 'https://geocoding-api.open-meteo.com/v1/search',
    forecastUrl: process.env.FORECAST_URL ?? 'https://api.open-meteo.com/v1/forecast',
    marineUrl: process.env.MARINE_URL ?? 'https://marine-api.open-meteo.com/v1/marine',
    timeoutMs: 10_000,
    forecastDays: 7,
  },
  db: {
    path: process.env.DB_PATH ?? 'data/weather.db',
  },
  cache: {
    // Stored forecasts older than this are refetched. Open-Meteo models update every few hours.
    ttlMs: Number(process.env.CACHE_TTL_MINUTES ?? 180) * 60_000,
  },
};
