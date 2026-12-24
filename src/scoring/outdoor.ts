import type { DailyWeather } from '../clients/openMeteo.js';
import { band, scale } from './scale.js';
import { thresholds } from './thresholds.js';

/** WMO weather code -> 0..1 (1 = dry and clear, 0 = rain, snow or storm). */
function weatherCodeScore(code: number): number {
  if (code <= 3) return 1; // clear to overcast
  if (code === 45 || code === 48) return 0.5; // fog
  if (code >= 51 && code <= 57) return 0.4; // drizzle
  return 0; // rain, snow, showers, thunderstorm
}

/** 0-100 for walking around outside. */
export function scoreOutdoor(day: DailyWeather): number {
  const t = thresholds.outdoor;
  const sunShare = day.daylightSeconds > 0 ? Math.min(1, day.sunshineSeconds / day.daylightSeconds) : 0;

  return Math.round(
    scale(day.precipitationSum, t.rainMm.best, t.rainMm.worst) * t.weights.rain +
      band(day.tempMax, t.tempC) * t.weights.temp +
      sunShare * t.weights.sunshine +
      scale(day.windSpeedMax, t.windKmh.best, t.windKmh.worst) * t.weights.wind +
      weatherCodeScore(day.weatherCode) * t.weights.weatherCode,
  );
}
